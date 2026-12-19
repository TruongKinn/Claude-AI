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
import vn.xnk.common.crypto.FieldCipher;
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

    private final ServiceKeyring keyring;

    public DynamicApiService(DataSource dataSource, PlatformTransactionManager txManager, ServiceKeyring keyring) {
        this.keyring = keyring;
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

    /**
     * Kết quả một lần gọi: các dòng của trang, tổng số dòng và tên cột. {@code stillEncrypted} là các cột còn
     * mang giá trị mã hóa (enc:v1:...) vì chưa được cấu hình giải mã.
     */
    public record Page(List<Map<String, Object>> data, long total, int page, int size, List<String> columns,
            List<String> stillEncrypted) {
    }

    private static final Pattern COLUMN_NAME = Pattern.compile("[a-zA-Z_][a-zA-Z0-9_]{0,62}");

    /** Chuẩn hóa danh sách cột giải mã: bỏ trống/trùng, kiểm tra tên cột. */
    public static List<String> cleanDecryptColumns(List<String> columns) {
        Set<String> out = new LinkedHashSet<>();
        if (columns != null) {
            for (String c : columns) {
                String name = c == null ? "" : c.strip();
                if (name.isEmpty()) {
                    continue;
                }
                if (!COLUMN_NAME.matcher(name).matches()) {
                    throw new ApiException(ErrorCode.VALIDATION_ERROR, "Tên cột giải mã không hợp lệ: " + name);
                }
                out.add(name);
            }
        }
        if (out.size() > 50) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Tối đa 50 cột giải mã");
        }
        return new ArrayList<>(out);
    }

    /** Giải mã tại chỗ các cột đã cấu hình; trả về các cột khác còn giá trị mã hóa. */
    private List<String> decrypt(List<Map<String, Object>> rows, List<String> decryptColumns) {
        Set<String> wanted = new java.util.HashSet<>();
        for (String c : decryptColumns) {
            wanted.add(c.toLowerCase(java.util.Locale.ROOT));
        }
        Set<String> still = new LinkedHashSet<>();
        for (Map<String, Object> row : rows) {
            for (Map.Entry<String, Object> e : row.entrySet()) {
                if (!(e.getValue() instanceof String s) || !FieldCipher.isEncrypted(s)) {
                    continue;
                }
                if (!wanted.contains(e.getKey().toLowerCase(java.util.Locale.ROOT))) {
                    still.add(e.getKey());
                    continue;
                }
                try {
                    String plain = keyring.decrypt(s);
                    e.setValue(toNumberIfPossible(plain));
                } catch (RuntimeException ex) {
                    throw new ApiException(ErrorCode.VALIDATION_ERROR,
                            "Không giải mã được cột " + e.getKey() + ": khóa không khớp hoặc dữ liệu hỏng");
                }
            }
        }
        return new ArrayList<>(still);
    }

    private static Object toNumberIfPossible(String plain) {
        try {
            return new java.math.BigDecimal(plain.trim());
        } catch (NumberFormatException ex) {
            return plain;
        }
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

    public Page run(String sqlData, String sqlCount, Map<String, String> query, int page, int size,
            List<String> decryptColumns) {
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
        Page raw;
        try {
            raw = readOnlyTx.execute(status -> {
                jdbc.execute("SET LOCAL statement_timeout = " + (TIMEOUT_SECONDS * 1000));
                List<Map<String, Object>> rows = named.queryForList(dataSql, args);
                Long total = named.queryForObject(countSql, args, Long.class);
                List<String> columns = rows.isEmpty() ? List.of() : new ArrayList<>(rows.get(0).keySet());
                return new Page(rows, total == null ? 0 : total, safePage, safeSize, columns, List.of());
            });
        } catch (DataAccessException e) {
            Throwable root = e.getMostSpecificCause();
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Lỗi SQL: " + root.getMessage());
        }
        // Giải mã ngoài giao dịch chỉ-đọc: kho khóa có thể cần đọc hoặc tạo khóa.
        List<String> still = decrypt(raw.data(), decryptColumns == null ? List.of() : decryptColumns);
        return new Page(raw.data(), raw.total(), raw.page(), raw.size(), raw.columns(), still);
    }
}
