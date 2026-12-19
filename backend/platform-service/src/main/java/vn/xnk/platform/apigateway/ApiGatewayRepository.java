package vn.xnk.platform.apigateway;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Truy cập bảng client, cấu hình API và nhật ký gọi API của gateway (schema platform). */
@Repository
public class ApiGatewayRepository {

    private final JdbcTemplate jdbc;

    public ApiGatewayRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ---- client ----

    public record ClientRow(UUID id, String code, String name, boolean enabled, Instant createdAt,
            Instant rotatedAt, String secretHash, String keyEnc) {
    }

    private static final String CLIENT_COLUMNS = "id, code, name, enabled, created_at, rotated_at, secret_hash, key_enc";

    public Optional<ClientRow> clientBySecretHash(String hash) {
        return jdbc.query("SELECT " + CLIENT_COLUMNS + " FROM platform.api_client WHERE secret_hash = ?",
                ApiGatewayRepository::mapClient, hash).stream().findFirst();
    }

    public Optional<ClientRow> clientByCode(String code) {
        return jdbc.query("SELECT " + CLIENT_COLUMNS + " FROM platform.api_client WHERE code = ?",
                ApiGatewayRepository::mapClient, code).stream().findFirst();
    }

    public Optional<ClientRow> clientById(UUID id) {
        return jdbc.query("SELECT " + CLIENT_COLUMNS + " FROM platform.api_client WHERE id = ?",
                ApiGatewayRepository::mapClient, id).stream().findFirst();
    }

    public List<ClientRow> clients() {
        return jdbc.query("SELECT " + CLIENT_COLUMNS + " FROM platform.api_client ORDER BY code",
                ApiGatewayRepository::mapClient);
    }

    public void insertClient(UUID id, String code, String name, String secretHash, String keyEnc, Instant now) {
        jdbc.update("INSERT INTO platform.api_client (id, code, name, secret_hash, key_enc, enabled, created_at,"
                + " rotated_at) VALUES (?, ?, ?, ?, ?, true, ?, ?)", id, code, name, secretHash, keyEnc, ts(now),
                ts(now));
    }

    public void rotateSecret(UUID id, String secretHash, String keyEnc, Instant now) {
        jdbc.update("UPDATE platform.api_client SET secret_hash = ?, key_enc = ?, rotated_at = ? WHERE id = ?",
                secretHash, keyEnc, ts(now), id);
    }

    public void setClientEnabled(UUID id, boolean enabled) {
        jdbc.update("UPDATE platform.api_client SET enabled = ? WHERE id = ?", enabled, id);
    }

    // ---- cấu hình API ----

    public record EndpointRow(UUID id, String code, String method, String path, String description, boolean enabled,
            int rateLimitPerMinute, Instant updatedAt, String sqlData, String sqlCount, List<String> decryptColumns,
            String accessKeyHash, String accessKeyEnc, UUID encryptionClientId) {
        /** API động: có câu SQL do quản trị cấu hình. */
        public boolean custom() {
            return sqlData != null;
        }
    }

    private static final String ENDPOINT_COLUMNS = "id, code, method, path, description, enabled,"
            + " rate_limit_per_minute, updated_at, sql_data, sql_count, decrypt_columns, access_key_hash, access_key_enc,"
            + " encryption_client_id";

    public Optional<EndpointRow> endpoint(String code) {
        return jdbc.query("SELECT " + ENDPOINT_COLUMNS + " FROM platform.api_endpoint WHERE code = ?",
                ApiGatewayRepository::mapEndpoint, code).stream().findFirst();
    }

    public Optional<EndpointRow> endpointById(UUID id) {
        return jdbc.query("SELECT " + ENDPOINT_COLUMNS + " FROM platform.api_endpoint WHERE id = ?",
                ApiGatewayRepository::mapEndpoint, id).stream().findFirst();
    }

    public List<EndpointRow> endpoints() {
        return jdbc.query("SELECT " + ENDPOINT_COLUMNS + " FROM platform.api_endpoint ORDER BY code",
                ApiGatewayRepository::mapEndpoint);
    }

    public void updateEndpoint(String code, boolean enabled, int rateLimitPerMinute, Instant now) {
        jdbc.update("UPDATE platform.api_endpoint SET enabled = ?, rate_limit_per_minute = ?, updated_at = ?"
                + " WHERE code = ?", enabled, rateLimitPerMinute, ts(now), code);
    }

    /** API động luôn gọi bằng POST, đường dẫn {@code /api/common/v1/{id}}. */
    public void insertCustomEndpoint(UUID id, String code, String description, int rateLimit, String sqlData,
            String sqlCount, List<String> decryptColumns, UUID encryptionClientId, String accessKeyHash,
            String accessKeyEnc, Instant now) {
        jdbc.update("INSERT INTO platform.api_endpoint (id, code, method, path, description, enabled,"
                + " rate_limit_per_minute, updated_at, sql_data, sql_count, decrypt_columns, encryption_client_id,"
                + " access_key_hash, access_key_enc) VALUES (?, ?, 'POST', ?, ?, true, ?, ?, ?, ?, ?, ?, ?, ?)",
                id, code, CommonApiGateway.PREFIX + id, description, rateLimit, ts(now), sqlData, sqlCount,
                joinColumns(decryptColumns), encryptionClientId, accessKeyHash, accessKeyEnc);
    }

    public void updateCustomEndpoint(String code, String description, String sqlData, String sqlCount,
            List<String> decryptColumns, UUID encryptionClientId, Instant now) {
        jdbc.update("UPDATE platform.api_endpoint SET description = ?, sql_data = ?, sql_count = ?,"
                + " decrypt_columns = ?, encryption_client_id = ?, updated_at = ? WHERE code = ?"
                + " AND sql_data IS NOT NULL",
                description, sqlData, sqlCount, joinColumns(decryptColumns), encryptionClientId, ts(now), code);
    }

    /** Đặt khóa truy cập mới cho một API (kể cả API cố định như ping). */
    public void setAccessKey(String code, String hash, String enc, Instant now) {
        jdbc.update("UPDATE platform.api_endpoint SET access_key_hash = ?, access_key_enc = ?, updated_at = ?"
                + " WHERE code = ?", hash, enc, ts(now), code);
    }

    private static String joinColumns(List<String> columns) {
        return columns == null || columns.isEmpty() ? null : String.join(",", columns);
    }

    private static List<String> splitColumns(String stored) {
        return stored == null || stored.isBlank() ? List.of() : List.of(stored.split(","));
    }

    public int deleteCustomEndpoint(String code) {
        return jdbc.update("DELETE FROM platform.api_endpoint WHERE code = ? AND sql_data IS NOT NULL", code);
    }

    // ---- nhật ký ----

    public record LogRow(long id, Instant occurredAt, String apiCode, String clientCode, String method, String path,
            int status, String outcome, int durationMs, String remoteIp) {
    }

    public record LogEntry(Instant occurredAt, String apiCode, String clientCode, String method, String path,
            int status, String outcome, int durationMs, String remoteIp) {
    }

    public record ApiSummaryRow(String apiCode, long total, long failed, Instant lastCalledAt) {
    }

    public void insertLog(LogEntry e) {
        jdbc.update("INSERT INTO platform.api_call_log (occurred_at, api_code, client_code, method, path, status,"
                + " outcome, duration_ms, remote_ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                ts(e.occurredAt()), e.apiCode(), e.clientCode(), e.method(), truncate(e.path(), 512), e.status(),
                e.outcome(), e.durationMs(), truncate(e.remoteIp(), 64));
    }

    public List<LogRow> logs(String apiCode, String clientCode, String outcome, int limit) {
        StringBuilder sql = new StringBuilder("SELECT id, occurred_at, api_code, client_code, method, path, status,"
                + " outcome, duration_ms, remote_ip FROM platform.api_call_log WHERE 1 = 1");
        List<Object> args = new ArrayList<>();
        if (apiCode != null) {
            sql.append(" AND api_code = ?");
            args.add(apiCode);
        }
        if (clientCode != null) {
            sql.append(" AND client_code = ?");
            args.add(clientCode);
        }
        if (outcome != null) {
            sql.append(" AND outcome = ?");
            args.add(outcome);
        }
        sql.append(" ORDER BY occurred_at DESC, id DESC LIMIT ?");
        args.add(limit);
        return jdbc.query(sql.toString(), ApiGatewayRepository::mapLog, args.toArray());
    }

    public List<ApiSummaryRow> summary() {
        return jdbc.query("SELECT e.code, COUNT(l.id) AS total,"
                + " COUNT(l.id) FILTER (WHERE l.outcome <> 'OK') AS failed, MAX(l.occurred_at) AS last_called"
                + " FROM platform.api_endpoint e LEFT JOIN platform.api_call_log l ON l.api_code = e.code"
                + " GROUP BY e.code ORDER BY e.code",
                (rs, n) -> new ApiSummaryRow(rs.getString("code"), rs.getLong("total"), rs.getLong("failed"),
                        instant(rs, "last_called")));
    }

    public int purgeLogs(String apiCode) {
        return jdbc.update("DELETE FROM platform.api_call_log WHERE api_code = ?", apiCode);
    }

    // ---- ánh xạ ----

    private static ClientRow mapClient(ResultSet rs, int n) throws SQLException {
        return new ClientRow(rs.getObject("id", UUID.class), rs.getString("code"), rs.getString("name"),
                rs.getBoolean("enabled"), instant(rs, "created_at"), instant(rs, "rotated_at"),
                rs.getString("secret_hash"), rs.getString("key_enc"));
    }

    private static EndpointRow mapEndpoint(ResultSet rs, int n) throws SQLException {
        return new EndpointRow(rs.getObject("id", UUID.class), rs.getString("code"), rs.getString("method"),
                rs.getString("path"), rs.getString("description"), rs.getBoolean("enabled"),
                rs.getInt("rate_limit_per_minute"), instant(rs, "updated_at"), rs.getString("sql_data"),
                rs.getString("sql_count"), splitColumns(rs.getString("decrypt_columns")), rs.getString("access_key_hash"),
                rs.getString("access_key_enc"), rs.getObject("encryption_client_id", UUID.class));
    }

    private static LogRow mapLog(ResultSet rs, int n) throws SQLException {
        return new LogRow(rs.getLong("id"), instant(rs, "occurred_at"), rs.getString("api_code"),
                rs.getString("client_code"), rs.getString("method"), rs.getString("path"), rs.getInt("status"),
                rs.getString("outcome"), rs.getInt("duration_ms"), rs.getString("remote_ip"));
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant();
    }

    private static Timestamp ts(Instant i) {
        return Timestamp.from(i);
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }
}
