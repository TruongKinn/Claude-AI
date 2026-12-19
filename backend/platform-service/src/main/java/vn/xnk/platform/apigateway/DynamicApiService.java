package vn.xnk.platform.apigateway;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.sql.DataSource;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Chạy câu SQL do quản trị cấu hình cho API động. Chỉ nhận SELECT/WITH một câu lệnh, tham số dạng {@code :ten}
 * (ràng buộc, không nối chuỗi), chạy trong giao dịch chỉ-đọc có giới hạn thời gian. Tham số {@code :page} và
 * {@code :size} do hệ thống cấp.
 */
@Service
public class DynamicApiService {

    static final int MAX_SIZE = 1000;
    static final int DEFAULT_SIZE = 50;
    private static final int TIMEOUT_SECONDS = 10;
    private static final Pattern START = Pattern.compile("(?is)^\\s*(select|with)\\b.*");
    private static final Pattern PARAM = Pattern.compile("(?<!:):([a-zA-Z_][a-zA-Z0-9_]*)");
    private static final Set<String> RESERVED = Set.of("page", "size", "limit", "offset");

    private final NamedParameterJdbcTemplate named;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate readOnlyTx;

    public DynamicApiService(DataSource dataSource, PlatformTransactionManager txManager) {
        this.jdbc = new JdbcTemplate(dataSource);
        this.named = new NamedParameterJdbcTemplate(jdbc);
        this.readOnlyTx = new TransactionTemplate(txManager);
        this.readOnlyTx.setReadOnly(true);
        this.readOnlyTx.setTimeout(TIMEOUT_SECONDS);
    }

    public record ColumnInfo(String name, String type) {
    }

    public record TableInfo(String schema, String table, List<ColumnInfo> columns) {
    }

    /** Bảng và cột mà tài khoản DB đọc được (information_schema chỉ liệt kê đối tượng có quyền). */
    public List<TableInfo> tables() {
        Map<String, TableInfo> byKey = new LinkedHashMap<>();
        jdbc.query("SELECT table_schema, table_name, column_name, data_type FROM information_schema.columns"
                + " WHERE table_schema NOT IN ('pg_catalog', 'information_schema')"
                + " ORDER BY table_schema, table_name, ordinal_position", rs -> {
                    String schema = rs.getString("table_schema");
                    String table = rs.getString("table_name");
                    byKey.computeIfAbsent(schema + "." + table, k -> new TableInfo(schema, table, new ArrayList<>()))
                            .columns().add(new ColumnInfo(rs.getString("column_name"), rs.getString("data_type")));
                });
        return new ArrayList<>(byKey.values());
    }

    /** Kết quả một lần gọi: các dòng của trang, tổng số dòng và tên cột. */
    public record Page(List<Map<String, Object>> data, long total, int page, int size, List<String> columns) {
    }

    /** Kiểm tra cú pháp an toàn tối thiểu; không thay cho quyền đọc của tài khoản DB. */
    public static void validate(String sql, String label) {
        if (sql == null || sql.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, label + " không được để trống");
        }
        String body = sql.strip();
        while (body.endsWith(";")) {
            body = body.substring(0, body.length() - 1).strip();
        }
        if (!START.matcher(body).matches()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, label + " phải bắt đầu bằng SELECT hoặc WITH");
        }
        if (body.contains(";")) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, label + " chỉ được một câu lệnh");
        }
    }

    public static String clean(String sql) {
        if (sql == null) {
            return null;
        }
        String body = sql.strip();
        while (body.endsWith(";")) {
            body = body.substring(0, body.length() - 1).strip();
        }
        return body.isEmpty() ? null : body;
    }

    /** Tên các tham số người gọi phải truyền (không tính page/size). */
    public static List<String> paramNames(String... sqls) {
        Set<String> names = new LinkedHashSet<>();
        for (String sql : sqls) {
            if (sql == null) {
                continue;
            }
            Matcher m = PARAM.matcher(sql);
            while (m.find()) {
                if (!RESERVED.contains(m.group(1))) {
                    names.add(m.group(1));
                }
            }
        }
        return new ArrayList<>(names);
    }

    public Page run(String sqlData, String sqlCount, Map<String, String> query, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = size < 1 ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
        Map<String, Object> args = new LinkedHashMap<>();
        for (String name : paramNames(sqlData, sqlCount)) {
            args.put(name, query.get(name));
        }
        String dataSql = "SELECT * FROM (" + sqlData + ") AS t LIMIT " + safeSize + " OFFSET "
                + ((long) safePage * safeSize);
        String countSql = sqlCount != null && !sqlCount.isBlank() ? sqlCount
                : "SELECT count(*) FROM (" + sqlData + ") AS t";
        try {
            return readOnlyTx.execute(status -> {
                jdbc.execute("SET LOCAL statement_timeout = " + (TIMEOUT_SECONDS * 1000));
                List<Map<String, Object>> rows = named.queryForList(dataSql, args);
                Long total = named.queryForObject(countSql, args, Long.class);
                List<String> columns = rows.isEmpty() ? List.of() : new ArrayList<>(rows.get(0).keySet());
                return new Page(rows, total == null ? 0 : total, safePage, safeSize, columns);
            });
        } catch (DataAccessException e) {
            Throwable root = e.getMostSpecificCause();
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Lỗi SQL: " + root.getMessage());
        }
    }
}
