package vn.xnk.common.crypto;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Khóa mã hóa lưu trong bảng {@code crypto_key} của schema service. Mỗi service có khóa riêng trong schema của mình,
 * vì mỗi role DB chỉ đọc được schema của chính nó.
 *
 * <p>Khi chưa có khóa nào, khóa đầu tiên (phiên bản 1) được sinh ngẫu nhiên ở lần dùng đầu tiên. Khóa được nạp vào bộ
 * nhớ và làm mới định kỳ, để các instance khác thấy khóa mới sau khi xoay vòng. Xoay vòng chỉ tạo khóa mới và đưa
 * khóa cũ về RETIRED; dữ liệu cũ được mã hóa lại bởi {@link ColumnEncryptionService}.
 */
public class CryptoKeyStore implements KeySource {

    private static final Logger log = LoggerFactory.getLogger(CryptoKeyStore.class);

    public static final String ALGORITHM = "AES-256-GCM";
    private static final String ACTIVE = "ACTIVE";
    private static final String RETIRED = "RETIRED";

    /** Thông tin một khóa, không kèm vật liệu khóa. */
    public record KeyMeta(int version, String status, String algorithm, String storage, Instant createdAt,
            Instant retiredAt) {
    }

    private record KeyRow(int version, String status, String material, Instant createdAt, Instant retiredAt) {
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final SecretKey kek;
    private final Map<Integer, SecretKey> keys = new ConcurrentHashMap<>();
    private volatile int active;

    public CryptoKeyStore(JdbcTemplate jdbc, TransactionTemplate tx, CryptoProperties properties) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.kek = decodeKek(properties.kek());
        if (kek == null) {
            log.warn("XNK_CRYPTO_KEK chưa được cấu hình: khóa mã hóa đang được lưu dạng thô trong DB");
        }
    }

    @Override
    public int activeVersion() {
        if (active == 0) {
            ensureLoaded();
        }
        return active;
    }

    @Override
    public SecretKey key(int version) {
        SecretKey key = keys.get(version);
        if (key == null) {
            // Có thể là khóa vừa được xoay vòng ở instance khác: nạp lại một lần rồi mới báo lỗi.
            reload();
            key = keys.get(version);
        }
        if (key == null) {
            throw new IllegalStateException("Không tìm thấy khóa mã hóa phiên bản " + version);
        }
        return key;
    }

    /** Bootstrap lần đầu: tạo khóa đầu tiên nếu bảng chưa có khóa nào. Gọi lại an toàn. */
    public synchronized void ensureLoaded() {
        if (active == 0) {
            Integer count = jdbc.queryForObject(
                    "SELECT count(*) FROM crypto_key WHERE status = ?", Integer.class, ACTIVE);
            if (count == null || count == 0) {
                insertNewKey(true);
                log.info("Đã tạo khóa mã hóa đầu tiên ({})", ALGORITHM);
            }
            reload();
        }
    }

    /** Nạp lại toàn bộ khóa từ DB. Chạy định kỳ và khi gặp phiên bản chưa biết. */
    @Scheduled(fixedDelay = 300_000L, initialDelay = 300_000L)
    public synchronized void reload() {
        List<KeyRow> rows = jdbc.query(
                "SELECT key_version, status, key_material, created_at, retired_at FROM crypto_key ORDER BY key_version",
                (rs, i) -> new KeyRow(rs.getInt("key_version"), rs.getString("status"), rs.getString("key_material"),
                        rs.getObject("created_at", OffsetDateTime.class).toInstant(),
                        toInstant(rs.getObject("retired_at", OffsetDateTime.class))));
        int newActive = 0;
        for (KeyRow row : rows) {
            keys.computeIfAbsent(row.version(), v -> unwrap(row.material()));
            if (ACTIVE.equals(row.status())) {
                newActive = row.version();
            }
        }
        active = newActive;
    }

    public synchronized List<KeyMeta> list() {
        ensureLoaded();
        return jdbc.query(
                "SELECT key_version, status, key_material, created_at, retired_at FROM crypto_key ORDER BY key_version",
                (rs, i) -> new KeyMeta(rs.getInt("key_version"), rs.getString("status"), ALGORITHM,
                        storageOf(rs.getString("key_material")),
                        rs.getObject("created_at", OffsetDateTime.class).toInstant(),
                        toInstant(rs.getObject("retired_at", OffsetDateTime.class))));
    }

    /**
     * Xoay vòng: khóa ACTIVE hiện tại chuyển sang RETIRED, tạo khóa mới ACTIVE trong cùng transaction. Dữ liệu cũ
     * vẫn giải mã được; gọi {@link ColumnEncryptionService#reencryptAll()} để chuyển dữ liệu sang khóa mới.
     */
    public synchronized int rotate() {
        ensureLoaded();
        Integer newVersion = tx.execute(status -> {
            jdbc.update("UPDATE crypto_key SET status = ?, retired_at = now() WHERE status = ?", RETIRED, ACTIVE);
            return insertNewKeyReturningVersion();
        });
        reload();
        log.info("Đã xoay vòng khóa mã hóa, khóa mới phiên bản {}", newVersion);
        return newVersion == null ? active : newVersion;
    }

    private void insertNewKey(boolean ignoreConflict) {
        String sql = "INSERT INTO crypto_key (key_version, algorithm, key_material, status, created_at) "
                + "SELECT COALESCE(MAX(key_version), 0) + 1, ?, ?, ?, now() FROM crypto_key"
                + (ignoreConflict ? " ON CONFLICT DO NOTHING" : "");
        jdbc.update(sql, ALGORITHM, wrap(generateKey()), ACTIVE);
    }

    private Integer insertNewKeyReturningVersion() {
        insertNewKey(false);
        return jdbc.queryForObject("SELECT MAX(key_version) FROM crypto_key WHERE status = ?", Integer.class, ACTIVE);
    }

    private static SecretKey generateKey() {
        try {
            KeyGenerator generator = KeyGenerator.getInstance("AES");
            generator.init(256);
            return generator.generateKey();
        } catch (java.security.NoSuchAlgorithmException ex) {
            throw new IllegalStateException("JVM không hỗ trợ AES", ex);
        }
    }

    /** Vật liệu khóa lưu DB: {@code kek:<base64>} nếu có KEK, ngược lại {@code raw:<base64>}. */
    private String wrap(SecretKey key) {
        byte[] raw = key.getEncoded();
        if (kek == null) {
            return "raw:" + Base64.getEncoder().encodeToString(raw);
        }
        return "kek:" + Base64.getEncoder().encodeToString(AesGcm.seal(kek, raw));
    }

    private SecretKey unwrap(String material) {
        if (material == null) {
            throw new IllegalStateException("Khóa mã hóa không có vật liệu");
        }
        if (material.startsWith("raw:")) {
            return new SecretKeySpec(Base64.getDecoder().decode(material.substring(4)), "AES");
        }
        if (material.startsWith("kek:")) {
            if (kek == null) {
                throw new IllegalStateException("Khóa được bọc bằng KEK nhưng XNK_CRYPTO_KEK chưa được cấu hình");
            }
            byte[] raw = AesGcm.open(kek, Base64.getDecoder().decode(material.substring(4)));
            return new SecretKeySpec(raw, "AES");
        }
        throw new IllegalStateException("Định dạng vật liệu khóa không hợp lệ");
    }

    private static String storageOf(String material) {
        return material != null && material.startsWith("kek:") ? "kek" : "raw";
    }

    private static Instant toInstant(OffsetDateTime value) {
        return value == null ? null : value.toInstant();
    }

    private static SecretKey decodeKek(String encoded) {
        if (encoded == null || encoded.isBlank()) {
            return null;
        }
        byte[] raw = Base64.getDecoder().decode(encoded.trim());
        if (raw.length != 32) {
            throw new IllegalStateException("XNK_CRYPTO_KEK phải là 32 byte mã hóa base64");
        }
        return new SecretKeySpec(raw, "AES");
    }
}
