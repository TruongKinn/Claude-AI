package vn.xnk.common.idempotency;

import java.time.Instant;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Truy cập bảng {@code idempotency_key} (R17). Dùng JDBC vì cần INSERT ... ON CONFLICT. */
@Repository
public class IdempotencyKeyRepository {

    public record Stored(String requestHash, String response) {
    }

    private final JdbcTemplate jdbc;

    public IdempotencyKeyRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Xóa bản đã hết hạn rồi đặt chỗ mới. Trả {@code true} nếu đặt chỗ thành công. */
    public boolean tryReserve(String userId, String key, String requestHash, Instant expiresAt) {
        jdbc.update("DELETE FROM idempotency_key WHERE user_id = ? AND key = ? AND expires_at < now()", userId, key);
        int inserted = jdbc.update("""
                INSERT INTO idempotency_key (user_id, key, request_hash, expires_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT DO NOTHING
                """, userId, key, requestHash, java.sql.Timestamp.from(expiresAt));
        return inserted == 1;
    }

    public Optional<Stored> find(String userId, String key) {
        return jdbc.query("""
                        SELECT request_hash, response::text AS response FROM idempotency_key
                        WHERE user_id = ? AND key = ? AND expires_at >= now()
                        """,
                (rs, n) -> new Stored(rs.getString("request_hash"), rs.getString("response")),
                userId, key).stream().findFirst();
    }

    public void store(String userId, String key, String response) {
        jdbc.update("UPDATE idempotency_key SET response = ?::jsonb WHERE user_id = ? AND key = ?",
                response, userId, key);
    }

    /** Bỏ đặt chỗ khi xử lý lỗi 5xx để lần thử lại chạy được. */
    public void release(String userId, String key) {
        jdbc.update("DELETE FROM idempotency_key WHERE user_id = ? AND key = ? AND response IS NULL", userId, key);
    }
}
