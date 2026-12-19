package vn.xnk.common.crypto;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.EntityManagerFactory;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.metamodel.EntityType;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Tìm các cột đã khai báo {@link EncryptedDecimalConverter} qua metamodel JPA, rồi:
 * <ul>
 *   <li>{@link #statuses()}: đếm số dòng đã mã hóa và số dòng còn bản rõ cũ, cho màn hình quản trị;</li>
 *   <li>{@link #reencryptAll()}: mã hóa các giá trị chưa dùng khóa đang ACTIVE (bản rõ cũ và khóa đã xoay vòng).</li>
 * </ul>
 * Cập nhật dùng SQL thuần với điều kiện {@code col = giá trị đã đọc} nên không ghi đè thay đổi đồng thời của app.
 * Không tăng số phiên bản (@Version) của dòng: giá trị nghiệp vụ không đổi, chỉ đổi cách lưu.
 */
public class ColumnEncryptionService {

    private static final Logger log = LoggerFactory.getLogger(ColumnEncryptionService.class);
    static final int BATCH_SIZE = 500;

    /** Một cột được mã hóa: entity, bảng, cột khóa chính, cột mã hóa, số lẻ gốc. */
    public record Target(Class<?> entity, String table, String idColumn, String column, int scale) {
    }

    public record FieldStatus(String entity, String table, String column, long rows, long withValue, long encrypted,
            long plaintext) {
    }

    public record ReencryptResult(String table, String column, long converted) {
    }

    private final EntityManagerFactory emf;
    private final JdbcTemplate jdbc;
    private final FieldCipher cipher;
    private final KeySource keys;
    private volatile List<Target> targets;

    public ColumnEncryptionService(EntityManagerFactory emf, JdbcTemplate jdbc, FieldCipher cipher, KeySource keys) {
        this.emf = emf;
        this.jdbc = jdbc;
        this.cipher = cipher;
        this.keys = keys;
    }

    public List<Target> targets() {
        List<Target> current = targets;
        if (current == null) {
            current = scan();
            targets = current;
        }
        return current;
    }

    public List<FieldStatus> statuses() {
        List<FieldStatus> result = new ArrayList<>();
        for (Target t : targets()) {
            String sql = "SELECT count(*), count(" + t.column() + "), "
                    + "count(*) FILTER (WHERE " + t.column() + " LIKE 'enc:%') FROM " + t.table();
            FieldStatus status = jdbc.queryForObject(sql, (rs, i) -> {
                long rows = rs.getLong(1);
                long withValue = rs.getLong(2);
                long encrypted = rs.getLong(3);
                return new FieldStatus(t.entity().getSimpleName(), t.table(), t.column(), rows, withValue,
                        encrypted, withValue - encrypted);
            });
            result.add(status);
        }
        return result;
    }

    /** Mã hóa lại mọi giá trị không dùng khóa ACTIVE hiện tại. Trả về số dòng đã cập nhật theo từng cột. */
    public List<ReencryptResult> reencryptAll() {
        int active = keys.activeVersion();
        String keepPattern = FieldCipher.PREFIX + active + ":%";
        List<ReencryptResult> results = new ArrayList<>();
        for (Target t : targets()) {
            results.add(new ReencryptResult(t.table(), t.column(), reencryptColumn(t, keepPattern)));
        }
        return results;
    }

    private long reencryptColumn(Target t, String keepPattern) {
        String base = "SELECT " + t.idColumn() + ", " + t.column() + " FROM " + t.table()
                + " WHERE " + t.column() + " IS NOT NULL AND " + t.column() + " NOT LIKE ?";
        String update = "UPDATE " + t.table() + " SET " + t.column() + " = ? WHERE " + t.idColumn() + " = ? AND "
                + t.column() + " = ?";
        long converted = 0;
        Object cursor = null;
        while (true) {
            List<Object[]> batch;
            if (cursor == null) {
                batch = jdbc.query(base + " ORDER BY " + t.idColumn() + " LIMIT " + BATCH_SIZE,
                        (rs, i) -> new Object[] {rs.getObject(1), rs.getString(2)}, keepPattern);
            } else {
                batch = jdbc.query(base + " AND " + t.idColumn() + " > ? ORDER BY " + t.idColumn() + " LIMIT "
                        + BATCH_SIZE, (rs, i) -> new Object[] {rs.getObject(1), rs.getString(2)}, keepPattern, cursor);
            }
            for (Object[] row : batch) {
                String current = (String) row[1];
                BigDecimal value = cipher.decryptDecimal(current);
                String replacement = cipher.encryptDecimal(value, t.scale());
                converted += jdbc.update(update, replacement, row[0], current);
            }
            if (batch.size() < BATCH_SIZE) {
                break;
            }
            cursor = batch.get(batch.size() - 1)[0];
        }
        if (converted > 0) {
            log.info("Đã mã hóa lại {} giá trị trong {}.{}", converted, t.table(), t.column());
        }
        return converted;
    }

    private List<Target> scan() {
        List<Target> found = new ArrayList<>();
        for (EntityType<?> type : emf.getMetamodel().getEntities()) {
            Class<?> javaType = type.getJavaType();
            Table table = javaType.getAnnotation(Table.class);
            if (table == null) {
                continue;
            }
            String idColumn = null;
            List<Field> encryptedFields = new ArrayList<>();
            for (Class<?> c = javaType; c != null && c != Object.class; c = c.getSuperclass()) {
                for (Field f : c.getDeclaredFields()) {
                    if (f.isAnnotationPresent(Id.class)) {
                        idColumn = columnName(f);
                    }
                    Convert convert = f.getAnnotation(Convert.class);
                    if (convert != null && EncryptedDecimalConverter.class.isAssignableFrom(convert.converter())) {
                        encryptedFields.add(f);
                    }
                }
            }
            for (Field f : encryptedFields) {
                Convert convert = f.getAnnotation(Convert.class);
                found.add(new Target(javaType, table.name(), idColumn, columnName(f), scaleOf(convert)));
            }
        }
        return List.copyOf(found);
    }

    /** Tên cột: theo {@code @Column(name)}; nếu không khai báo thì theo quy ước snake_case của Spring Boot. */
    private static String columnName(Field field) {
        Column column = field.getAnnotation(Column.class);
        if (column != null && !column.name().isBlank()) {
            return column.name();
        }
        return field.getName().replaceAll("([a-z0-9])([A-Z])", "$1_$2").toLowerCase(java.util.Locale.ROOT);
    }

    private static int scaleOf(Convert convert) {
        try {
            return ((EncryptedDecimalConverter) convert.converter().getDeclaredConstructor().newInstance()).scale();
        } catch (ReflectiveOperationException ex) {
            throw new IllegalStateException("Không tạo được converter " + convert.converter().getName(), ex);
        }
    }
}
