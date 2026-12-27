package vn.xnk.platform.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import jakarta.mail.internet.MimeUtility;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextCache;
import vn.xnk.common.security.Realm;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestTokens;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.PlatformServiceApplication;

/**
 * Nền chung cho test tích hợp của platform-service: PostgreSQL, Kafka, Redis, OpenSearch, MinIO và MailHog
 * thật (Testcontainers). JWT thật do {@link TestTokens} ký; ngữ cảnh phân quyền đi qua {@link AccessContextCache}
 * giả để mỗi test chọn quyền và phạm vi của người gọi.
 */
@SpringBootTest(classes = PlatformServiceApplication.class, properties = {
        "xnk.outbox.relay.enabled=false",
        "xnk.access-context.listener.enabled=false",
        // Không test nào được gọi nhầm service thật đang chạy trên máy; test cần service giả thì tự ghi đè.
        "xnk.assistant.master-base-url=http://127.0.0.1:1",
        "xnk.assistant.trade-base-url=http://127.0.0.1:1",
        "xnk.assistant.logistics-base-url=http://127.0.0.1:1",
        "xnk.assistant.finance-base-url=http://127.0.0.1:1"})
@AutoConfigureMockMvc
public abstract class AbstractPlatformIT {

    protected static final ObjectMapper JSON = new ObjectMapper();
    private static final Map<String, AccessContext> CONTEXTS = new ConcurrentHashMap<>();
    protected static final TestTokens TOKENS = newTokens();
    protected static final String INTERNAL_ISSUER = TestTokens.INTERNAL_ISSUER;
    protected static final String PARTNER_ISSUER = TestTokens.PARTNER_ISSUER;
    protected static final String MINIO_ACCESS = "test-access";
    protected static final String MINIO_SECRET = "test-secret-key";

    private static final GenericContainer<?> MAILHOG = new GenericContainer<>(
            DockerImageName.parse("mailhog/mailhog:v1.0.1")).withExposedPorts(1025, 8025);

    /**
     * Máy chủ S3 giả lập (API tương thích S3) thay cho MinIO: image minio/minio không kéo được từ Docker Hub và Quay
     * trên máy này. Mã kết nối vẫn dùng MinIO client nên kiểm được chữ ký và đường dẫn đối tượng.
     */
    private static final GenericContainer<?> S3 = new GenericContainer<>(
            DockerImageName.parse("adobe/s3mock:latest")).withExposedPorts(9090)
            .withEnv("initialBuckets", "xnk-reports");

    static {
        MAILHOG.start();
        S3.start();
    }

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected KafkaTemplate<String, String> kafka;

    @MockitoBean
    protected AccessContextCache accessContexts;

    /**
     * Container OpenSearch báo cổng đã mở trước khi nút chính sẵn sàng; chờ cluster health (tối đa 3 phút) để tránh
     * các yêu cầu đầu tiên bị treo tới khi hết socket timeout.
     */
    private static void awaitOpenSearchReady(String baseUri) {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        long deadline = System.nanoTime() + Duration.ofMinutes(3).toNanos();
        while (true) {
            try {
                HttpResponse<String> health = http.send(HttpRequest.newBuilder(
                                URI.create(baseUri + "/_cluster/health?wait_for_status=yellow&timeout=10s"))
                        .timeout(Duration.ofSeconds(15)).GET().build(), HttpResponse.BodyHandlers.ofString());
                if (health.statusCode() == 200) {
                    return;
                }
            } catch (Exception ignored) {
                // Node chưa nhận kết nối: thử lại.
            }
            if (System.nanoTime() > deadline) {
                throw new IllegalStateException("OpenSearch chưa sẵn sàng sau 3 phút: " + baseUri);
            }
            try {
                Thread.sleep(2000);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(ex);
            }
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgreSQLContainer postgres = InfraContainers.postgres();
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.kafka.bootstrap-servers", () -> InfraContainers.kafka().getBootstrapServers());
        registry.add("spring.data.redis.host", () -> InfraContainers.redis().getHost());
        registry.add("spring.data.redis.port", () -> InfraContainers.redis().getMappedPort(6379));
        String openSearchUri = "http://" + InfraContainers.opensearch().getHost()
                + ":" + InfraContainers.opensearch().getMappedPort(9200);
        awaitOpenSearchReady(openSearchUri);
        registry.add("xnk.search.opensearch.uris", () -> openSearchUri);
        registry.add("xnk.storage.minio.endpoint", () -> "http://" + S3.getHost() + ":" + S3.getMappedPort(9090));
        registry.add("xnk.storage.minio.access-key", () -> MINIO_ACCESS);
        registry.add("xnk.storage.minio.secret-key", () -> MINIO_SECRET);
        registry.add("spring.mail.host", MAILHOG::getHost);
        registry.add("spring.mail.port", () -> MAILHOG.getMappedPort(1025));
        registry.add("xnk.security.issuers[0].issuer-uri", () -> INTERNAL_ISSUER);
        registry.add("xnk.security.issuers[0].jwk-set-uri", TOKENS::jwkSetUri);
        registry.add("xnk.security.issuers[1].issuer-uri", () -> PARTNER_ISSUER);
        registry.add("xnk.security.issuers[1].jwk-set-uri", TOKENS::jwkSetUri);
    }

    private static TestTokens newTokens() {
        try {
            return new TestTokens();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    // ---- Người gọi và phân quyền ----

    protected static AccessContext internalUser(UUID userId, String sub, Set<String> permissions, Set<UUID> branches) {
        return new AccessContext(userId, sub, Realm.INTERNAL, permissions, branches, Set.of(), Set.of(), Map.of());
    }

    protected static AccessContext partnerUser(UUID userId, String sub, Set<String> permissions, UUID partnerId) {
        return new AccessContext(userId, sub, Realm.PARTNER, permissions, Set.of(), Set.of(partnerId), Set.of(),
                Map.of());
    }

    /** Gắn ngữ cảnh phân quyền cho một sub; JWT có cùng sub sẽ được coi là người dùng này. */
    protected void grant(String sub, AccessContext ctx) {
        CONTEXTS.put(sub, ctx);
    }

    @BeforeEach
    void stubAccessContexts() {
        when(accessContexts.get(anyString())).thenAnswer(inv -> CONTEXTS.get(inv.getArgument(0)));
    }

    protected String bearer(String sub) {
        return "Bearer " + TOKENS.issue(INTERNAL_ISSUER, sub);
    }

    protected String partnerBearer(String sub) {
        return "Bearer " + TOKENS.issue(PARTNER_ISSUER, sub);
    }

    protected MvcResult call(MockHttpServletRequestBuilder request, String authorization) throws Exception {
        if (authorization != null) {
            request.header("Authorization", authorization);
        }
        return mvc.perform(request).andReturn();
    }

    // ---- Sự kiện Kafka ----

    protected EventEnvelope envelope(UUID eventId, String eventType, String aggregateType, UUID aggregateId,
            EventEnvelope.Actor actor, Map<String, Object> payload) {
        return new EventEnvelope(eventId, eventType, 1, Instant.now(), aggregateType, aggregateId, "trace-it",
                actor, JSON.valueToTree(payload));
    }

    protected void publish(String topic, EventEnvelope envelope) throws Exception {
        kafka.send(topic, envelope.aggregateId().toString(), JSON.writeValueAsString(envelope)).get();
    }

    // ---- Chờ bất đồng bộ ----

    protected static void await(String what, Duration timeout, BooleanSupplier condition) throws InterruptedException {
        long deadline = System.nanoTime() + timeout.toNanos();
        while (System.nanoTime() < deadline) {
            if (condition.getAsBoolean()) {
                return;
            }
            Thread.sleep(250);
        }
        throw new AssertionError("Hết thời gian chờ: " + what);
    }

    protected long count(String sql, Object... args) {
        Long n = jdbc.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }

    // ---- Mảng UUID cho cột uuid[] ----

    protected static String uuidArray(Set<UUID> ids) {
        return "{" + String.join(",", ids.stream().map(UUID::toString).toList()) + "}";
    }

    protected void insertRecipient(UUID userId, String sub, Realm realm, UUID partnerId, Set<UUID> branches,
            Set<String> permissions, String email, String locale) {
        jdbc.update("""
                INSERT INTO platform.notification_recipient
                    (user_id, keycloak_sub, realm, partner_id, branch_ids, permissions, email, locale, updated_at)
                VALUES (?, ?, ?, ?, ?::uuid[], ?::text[], ?, ?, now())
                ON CONFLICT (user_id) DO UPDATE SET realm = EXCLUDED.realm, partner_id = EXCLUDED.partner_id,
                    branch_ids = EXCLUDED.branch_ids, permissions = EXCLUDED.permissions,
                    email = EXCLUDED.email, locale = EXCLUDED.locale, updated_at = now()
                """, userId, sub, realm.name(), partnerId, uuidArray(branches),
                "{" + String.join(",", permissions) + "}", email, locale);
    }

    // ---- MailHog ----

    /** Các thư nhận được tới {@code to}, mỗi phần tử là tiêu đề và nội dung đã giải mã (UTF-8). */
    protected List<String> mailsTo(String to) throws Exception {
        String api = "http://" + MAILHOG.getHost() + ":" + MAILHOG.getMappedPort(8025) + "/api/v2/messages";
        HttpResponse<String> response = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create(api)).GET().build(), HttpResponse.BodyHandlers.ofString());
        JsonNode items = JSON.readTree(response.body()).path("items");
        List<String> matches = new ArrayList<>();
        for (JsonNode item : items) {
            for (JsonNode recipient : item.path("To")) {
                String address = recipient.path("Mailbox").asString() + "@" + recipient.path("Domain").asString();
                if (address.equals(to)) {
                    matches.add(decodeMessage(item));
                    break;
                }
            }
        }
        return matches;
    }

    /** Tiêu đề (RFC 2047) và nội dung (quoted-printable hoặc base64) được giải mã thành chuỗi UTF-8. */
    private static String decodeMessage(JsonNode item) throws Exception {
        JsonNode headers = item.path("Content").path("Headers");
        String subject = MimeUtility.decodeText(headers.path("Subject").path(0).asString());
        String encoding = headers.path("Content-Transfer-Encoding").path(0).asString().toLowerCase();
        String body = item.path("Content").path("Body").asString();
        String text;
        if (encoding.contains("quoted-printable") || encoding.contains("base64")) {
            String scheme = encoding.contains("base64") ? "base64" : "quoted-printable";
            try (InputStream in = MimeUtility.decode(
                    new ByteArrayInputStream(body.getBytes(StandardCharsets.US_ASCII)), scheme)) {
                text = new String(in.readAllBytes(), StandardCharsets.UTF_8);
            }
        } else {
            text = body;
        }
        return subject + "\n" + text;
    }

    protected static Map<String, Object> payload(Object... keyValues) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < keyValues.length; i += 2) {
            map.put(keyValues[i].toString(), keyValues[i + 1]);
        }
        return map;
    }

    protected static UUID newId() {
        return Ids.newUuidV7();
    }

    protected static BigDecimal money(String value) {
        return new BigDecimal(value);
    }

    protected static void assertStatus(MvcResult result, int expected) throws Exception {
        assertThat(result.getResponse().getStatus())
                .as("HTTP %s: %s", result.getRequest().getRequestURI(), result.getResponse().getContentAsString())
                .isEqualTo(expected);
    }
}
