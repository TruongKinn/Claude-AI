package vn.xnk.platform.apigateway;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * Gateway API common trên PostgreSQL thật: xác thực x-api-key và Basic, client/API bị tắt, giới hạn tốc độ,
 * nhật ký theo từng lần gọi, xóa nhật ký theo API, và quyền của màn quản trị.
 */
class CommonApiGatewayIT extends AbstractPlatformIT {

    private static final String ADMIN = "gw-admin";
    private static final String ADMIN_BASE = "/api/platform/v1/admin/common-api";
    private static final String PING = "/api/common/v1/ping";

    @org.springframework.beans.factory.annotation.Autowired
    private vn.xnk.common.crypto.FieldCipher cipher;

    private String adminAuth;

    @BeforeEach
    void setUp() {
        grant(ADMIN, internalUser(UUID.randomUUID(), ADMIN, Set.of("user:manage"), Set.of()));
        adminAuth = bearer(ADMIN);
    }

    @AfterEach
    void restorePing() {
        jdbc.update("UPDATE platform.api_endpoint SET enabled = true, rate_limit_per_minute = 60 WHERE code = 'ping'");
    }

    @Test
    void requestWithoutCredentialsIsRejectedAndLogged() throws Exception {
        MvcResult result = call(get(PING), null);

        assertStatus(result, 401);
        assertThat(result.getResponse().getHeader("WWW-Authenticate")).startsWith("Basic");
        assertThat(count("SELECT count(*) FROM platform.api_call_log WHERE path = ? AND outcome = 'AUTH_FAILED'",
                PING)).isGreaterThanOrEqualTo(1);
    }

    @Test
    void apiKeyCallSucceedsAndIsLogged() throws Exception {
        String code = "partner-" + uniq();
        String key = createClient(code);

        MvcResult result = call(get(PING).header("x-api-key", key), null);

        assertStatus(result, 200);
        assertThat(JSON.readTree(result.getResponse().getContentAsString()).get("status").asString()).isEqualTo("ok");
        assertThat(count("SELECT count(*) FROM platform.api_call_log WHERE client_code = ? AND api_code = 'ping'"
                + " AND outcome = 'OK' AND status = 200", code)).isEqualTo(1);
    }

    @Test
    void basicAuthWithClientCodeAndKeySucceeds() throws Exception {
        String code = "basic-" + uniq();
        String key = createClient(code);
        String basic = "Basic " + Base64.getEncoder().encodeToString((code + ":" + key).getBytes(StandardCharsets.UTF_8));

        MvcResult result = call(get(PING), basic);

        assertStatus(result, 200);
    }

    @Test
    void wrongKeyIsRejectedAndRotationRevokesOldKey() throws Exception {
        String code = "rotate-" + uniq();
        String oldKey = createClient(code);
        MvcResult rotated = call(post(ADMIN_BASE + "/clients/" + clientId(code) + "/rotate-key"), adminAuth);
        String newKey = JSON.readTree(rotated.getResponse().getContentAsString()).get("apiKey").asString();

        assertStatus(call(get(PING).header("x-api-key", "xnk_not-a-real-key"), null), 401);
        assertStatus(call(get(PING).header("x-api-key", oldKey), null), 401);
        assertStatus(call(get(PING).header("x-api-key", newKey), null), 200);
    }

    @Test
    void disabledClientIsForbidden() throws Exception {
        String code = "off-" + uniq();
        String key = createClient(code);
        patchClient(code, Map.of("enabled", false));

        MvcResult result = call(get(PING).header("x-api-key", key), null);

        assertStatus(result, 403);
        assertThat(count("SELECT count(*) FROM platform.api_call_log WHERE client_code = ?"
                + " AND outcome = 'CLIENT_DISABLED'", code)).isEqualTo(1);
    }

    @Test
    void disabledApiIsForbiddenForEveryClient() throws Exception {
        String code = "api-off-" + uniq();
        String key = createClient(code);
        patchEndpoint("ping", Map.of("enabled", false));

        MvcResult result = call(get(PING).header("x-api-key", key), null);

        assertStatus(result, 403);
        assertThat(count("SELECT count(*) FROM platform.api_call_log WHERE client_code = ?"
                + " AND outcome = 'API_DISABLED'", code)).isEqualTo(1);
    }

    @Test
    void unexposedPathIsNotFound() throws Exception {
        String code = "nf-" + uniq();
        String key = createClient(code);

        assertStatus(call(get("/api/common/v1/khong-co").header("x-api-key", key), null), 404);
        assertStatus(call(get("/api/common/v1/ping/extra").header("x-api-key", key), null), 404);
        assertStatus(call(post(PING).header("x-api-key", key), null), 404);
    }

    @Test
    void rateLimitReturns429AfterTheConfiguredCount() throws Exception {
        String code = "rate-" + uniq();
        String key = createClient(code);
        patchEndpoint("ping", Map.of("rateLimitPerMinute", 2));

        assertStatus(call(get(PING).header("x-api-key", key), null), 200);
        assertStatus(call(get(PING).header("x-api-key", key), null), 200);
        MvcResult limited = call(get(PING).header("x-api-key", key), null);

        assertStatus(limited, 429);
        assertThat(limited.getResponse().getHeader("Retry-After")).isEqualTo("60");
        assertThat(count("SELECT count(*) FROM platform.api_call_log WHERE client_code = ?"
                + " AND outcome = 'RATE_LIMITED'", code)).isEqualTo(1);
    }

    @Test
    void adminEndpointsRequireUserManage() throws Exception {
        String outsider = "outsider";
        grant(outsider, internalUser(UUID.randomUUID(), outsider, Set.of("master:read"), Set.of()));

        MvcResult result = call(get(ADMIN_BASE + "/clients"), bearer(outsider));

        assertStatus(result, 403);
    }

    @Test
    void adminSeesLogsAndPurgesOnlyOneApi() throws Exception {
        String code = "purge-" + uniq();
        String key = createClient(code);
        call(get(PING).header("x-api-key", key), null);

        MvcResult summary = call(get(ADMIN_BASE + "/logs/summary"), adminAuth);
        assertStatus(summary, 200);
        assertThat(JSON.readTree(summary.getResponse().getContentAsString()).toString()).contains("\"ping\"");

        MvcResult purged = call(delete(ADMIN_BASE + "/logs").param("apiCode", "ping"), adminAuth);
        assertStatus(purged, 200);
        assertThat(count("SELECT count(*) FROM platform.api_call_log WHERE api_code = 'ping'")).isZero();
    }

    @Test
    void purgeWithoutApiCodeIsRejected() throws Exception {
        MvcResult result = call(delete(ADMIN_BASE + "/logs").param("apiCode", " "), adminAuth);

        assertStatus(result, 422);
    }

    @Test
    void duplicateOrInvalidClientCodeIsRejected() throws Exception {
        String code = "dup-" + uniq();
        createClient(code);

        MvcResult duplicate = createClientRequest(code, "Trùng");
        MvcResult invalid = createClientRequest("A B", "Sai mã");

        assertStatus(duplicate, 400);
        assertStatus(invalid, 422);
    }

    // ---- hỗ trợ ----

    @Test
    void customSqlApiReturnsPagedDataWithCountAndRejectsWrites() throws Exception {
        String key = createClient("sql-" + uniq());
        String api = "api_" + uniq();
        String sql = "SELECT g AS n, :tag AS tag FROM generate_series(1, 25) AS g ORDER BY g";
        String body = JSON.writeValueAsString(Map.of("code", api, "description", "thử", "sqlData", sql,
                "sqlCount", "", "rateLimitPerMinute", 100));
        MvcResult created = call(post(ADMIN_BASE + "/endpoints").contentType("application/json").content(body), adminAuth);
        assertStatus(created, 200);
        String id = JSON.readTree(created.getResponse().getContentAsString()).get("id").asString();
        assertThat(JSON.readTree(created.getResponse().getContentAsString()).get("method").asString()).isEqualTo("POST");

        String search = JSON.writeValueAsString(Map.of("page", 1, "size", 10, "params", Map.of("tag", "x")));
        // GET và gọi bằng mã đều không còn tới được API động
        assertStatus(call(get("/api/common/v1/" + id).header("x-api-key", key), null), 404);
        assertStatus(call(post("/api/common/v1/" + api).contentType("application/json").content(search)
                .header("x-api-key", key), null), 404);

        MvcResult page = call(post("/api/common/v1/" + id).contentType("application/json").content(search)
                .header("x-api-key", key), null);

        assertStatus(page, 200);
        JsonNode json = JSON.readTree(page.getResponse().getContentAsString());
        assertThat(json.get("total").asLong()).isEqualTo(25);
        assertThat(json.get("data").size()).isEqualTo(10);
        assertThat(json.get("data").get(0).get("n").asInt()).isEqualTo(11);
        assertThat(json.get("data").get(0).get("tag").asString()).isEqualTo("x");

        String bad = JSON.writeValueAsString(Map.of("sqlData", "DELETE FROM platform.api_client", "params", Map.of()));
        assertStatus(call(post(ADMIN_BASE + "/endpoints/test").contentType("application/json").content(bad), adminAuth), 422);
        String chained = JSON.writeValueAsString(Map.of("sqlData", "SELECT 1; DELETE FROM platform.api_client",
                "params", Map.of()));
        assertStatus(call(post(ADMIN_BASE + "/endpoints/test").contentType("application/json").content(chained), adminAuth), 422);

        assertStatus(call(delete(ADMIN_BASE + "/endpoints/" + api), adminAuth), 200);
        assertStatus(call(post("/api/common/v1/" + id).contentType("application/json").content(search)
                .header("x-api-key", key), null), 404);
    }

    @Test
    void configuredColumnsAreDecryptedAndOthersStayEncrypted() throws Exception {
        String key = createClient("dec-" + uniq());
        String api = "dec_" + uniq();
        String secret = cipher.encryptText("123.4500");
        String body = JSON.writeValueAsString(Map.of("code", api, "sqlData", "SELECT :v AS amount, :v AS other",
                "decryptColumns", java.util.List.of("amount")));
        MvcResult created = call(post(ADMIN_BASE + "/endpoints").contentType("application/json").content(body), adminAuth);
        assertStatus(created, 200);
        String id = JSON.readTree(created.getResponse().getContentAsString()).get("id").asString();

        MvcResult result = call(post("/api/common/v1/" + id).contentType("application/json")
                .content(JSON.writeValueAsString(Map.of("params", Map.of("v", secret)))).header("x-api-key", key), null);

        assertStatus(result, 200);
        JsonNode row = JSON.readTree(result.getResponse().getContentAsString()).get("data").get(0);
        assertThat(row.get("amount").decimalValue()).isEqualByComparingTo("123.45");
        assertThat(row.get("other").asString()).startsWith("enc:v1:");

        String test = JSON.writeValueAsString(Map.of("sqlData", "SELECT :v AS amount", "params", Map.of("v", secret)));
        MvcResult tested = call(post(ADMIN_BASE + "/endpoints/test").contentType("application/json").content(test), adminAuth);
        assertThat(JSON.readTree(tested.getResponse().getContentAsString()).get("stillEncrypted").get(0).asString())
                .isEqualTo("amount");
    }

    @Test
    void schemaListsReadableTablesWithColumns() throws Exception {
        MvcResult result = call(get(ADMIN_BASE + "/schema"), adminAuth);

        assertStatus(result, 200);
        JsonNode tables = JSON.readTree(result.getResponse().getContentAsString());
        boolean found = false;
        for (JsonNode t : tables) {
            if ("api_endpoint".equals(t.get("table").asString()) && t.get("columns").size() > 3) {
                found = true;
            }
        }
        assertThat(found).isTrue();
    }

    @Test
    void decryptsColumnsEncryptedWithAnotherServicesKeySet() throws Exception {
        String schema = "keytest_" + uniq();
        javax.crypto.SecretKey key = new javax.crypto.spec.SecretKeySpec(new byte[32], "AES");
        jdbc.execute("CREATE SCHEMA " + schema);
        jdbc.execute("CREATE TABLE " + schema + ".crypto_key (key_version int, key_material text)");
        jdbc.update("INSERT INTO " + schema + ".crypto_key VALUES (77, ?)",
                "raw:" + Base64.getEncoder().encodeToString(key.getEncoded()));
        try {
            byte[] iv = new byte[12];
            javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            c.init(javax.crypto.Cipher.ENCRYPT_MODE, key, new javax.crypto.spec.GCMParameterSpec(128, iv));
            byte[] ct = c.doFinal("999.5000".getBytes(StandardCharsets.UTF_8));
            byte[] sealed = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, sealed, 0, iv.length);
            System.arraycopy(ct, 0, sealed, iv.length, ct.length);
            String enc = "enc:v1:77:" + Base64.getEncoder().encodeToString(sealed);

            String test = JSON.writeValueAsString(Map.of("sqlData", "SELECT :v AS total_value",
                    "params", Map.of("v", enc), "decryptColumns", java.util.List.of("total_value")));
            MvcResult r = call(post(ADMIN_BASE + "/endpoints/test").contentType("application/json").content(test), adminAuth);
            assertStatus(r, 200);
            assertThat(JSON.readTree(r.getResponse().getContentAsString()).get("data").get(0).get("total_value")
                    .decimalValue()).isEqualByComparingTo("999.5");
        } finally {
            jdbc.execute("DROP SCHEMA " + schema + " CASCADE");
        }
    }

    private String createClient(String code) throws Exception {
        MvcResult result = createClientRequest(code, "Đối tác " + code);
        assertStatus(result, 200);
        return JSON.readTree(result.getResponse().getContentAsString()).get("apiKey").asString();
    }

    private MvcResult createClientRequest(String code, String name) throws Exception {
        return call(post(ADMIN_BASE + "/clients").contentType("application/json")
                .content(JSON.writeValueAsString(Map.of("code", code, "name", name))), adminAuth);
    }

    private void patchClient(String code, Map<String, Object> body) throws Exception {
        assertStatus(call(patch(ADMIN_BASE + "/clients/" + clientId(code)).contentType("application/json")
                .content(JSON.writeValueAsString(body)), adminAuth), 200);
    }

    private void patchEndpoint(String code, Map<String, Object> body) throws Exception {
        assertStatus(call(patch(ADMIN_BASE + "/endpoints/" + code).contentType("application/json")
                .content(JSON.writeValueAsString(body)), adminAuth), 200);
    }

    private String clientId(String code) {
        return jdbc.queryForObject("SELECT id::text FROM platform.api_client WHERE code = ?", String.class, code);
    }

    private static String uniq() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
