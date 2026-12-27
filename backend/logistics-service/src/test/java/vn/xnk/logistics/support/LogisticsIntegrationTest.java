package vn.xnk.logistics.support;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.postgresql.PostgreSQLContainer;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextCache;
import vn.xnk.common.security.Realm;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestTokens;
import vn.xnk.logistics.LogisticsServiceApplication;

/**
 * Nền cho test tích hợp của logistics-service: PostgreSQL dùng chung container (R27), JWT hai realm qua JWKS cục bộ,
 * và {@link AccessContextCache} được thay bằng bản đệm trong bộ nhớ, tra theo {@code sub} của token. Phân quyền do
 * master-service cấp nên test khai báo trực tiếp {@link AccessContext} (xem permissions.md mục 5 và 6).
 */
@SpringBootTest(classes = LogisticsServiceApplication.class, properties = {
        "xnk.outbox.relay.enabled=false",
        "xnk.access-context.listener.enabled=false",
        "xnk.rate-limit.enabled=false",
        "xnk.jobs.scheduler-enabled=false",
        "xnk.jobs.supervisor-enabled=false",
        "spring.kafka.listener.auto-startup=false"})
@AutoConfigureMockMvc
public abstract class LogisticsIntegrationTest {

    protected static final String API = "/api/logistics/v1";
    protected static final TestTokens TOKENS = newTokens();
    protected static final Map<String, AccessContext> CONTEXTS = new ConcurrentHashMap<>();

    @MockitoBean
    protected AccessContextCache accessContextCache;

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected JdbcTemplate jdbc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgreSQLContainer pg = InfraContainers.postgres();
        registry.add("spring.datasource.url", pg::getJdbcUrl);
        registry.add("spring.datasource.username", pg::getUsername);
        registry.add("spring.datasource.password", pg::getPassword);
        // RateLimitConfig opens a Redis connection at startup, as in master-service tests (R23).
        org.testcontainers.containers.GenericContainer<?> redis = InfraContainers.redis();
        registry.add("spring.data.redis.host", redis::getHost);
        registry.add("spring.data.redis.port", () -> redis.getMappedPort(6379));
        registry.add("xnk.security.issuers[0].issuer-uri", () -> TestTokens.INTERNAL_ISSUER);
        registry.add("xnk.security.issuers[0].jwk-set-uri", TOKENS::jwkSetUri);
        registry.add("xnk.security.issuers[1].issuer-uri", () -> TestTokens.PARTNER_ISSUER);
        registry.add("xnk.security.issuers[1].jwk-set-uri", TOKENS::jwkSetUri);
        // Khóa MinIO lấy từ biến môi trường, có giá trị giả lập nếu chưa đặt; không phải bí mật thật.
        registry.add("xnk.storage.minio.access-key", () -> env("MINIO_ACCESS_KEY", "minio-access-placeholder"));
        registry.add("xnk.storage.minio.secret-key", () -> env("MINIO_SECRET_KEY", "minio-secret-placeholder"));
        registry.add("xnk.storage.minio.endpoint", () -> env("MINIO_ENDPOINT", "http://localhost:9000"));
    }

    @BeforeEach
    void stubAccessContext() {
        when(accessContextCache.get(anyString())).thenAnswer(inv -> CONTEXTS.get(inv.<String>getArgument(0)));
    }

    /** Đăng ký ngữ cảnh phân quyền cho sub và trả JWT hợp lệ của issuer tương ứng với realm. */
    protected String register(AccessContext ctx) {
        CONTEXTS.put(ctx.keycloakSub(), ctx);
        String issuer = ctx.realm() == Realm.PARTNER ? TestTokens.PARTNER_ISSUER : TestTokens.INTERNAL_ISSUER;
        return TOKENS.issue(issuer, ctx.keycloakSub());
    }

    protected static AccessContext internal(String sub, Set<String> permissions, UUID branchId) {
        return new AccessContext(UUID.randomUUID(), sub, Realm.INTERNAL, permissions, Set.of(branchId), Set.of(),
                Set.of(), Map.of());
    }

    protected static AccessContext partner(String sub, Set<String> permissions, UUID partnerId) {
        return new AccessContext(UUID.randomUUID(), sub, Realm.PARTNER, permissions, Set.of(), Set.of(partnerId),
                Set.of(), Map.of());
    }

    protected static String sub() {
        return "sub-" + UUID.randomUUID().toString().substring(0, 8);
    }

    protected static String env(String name, String fallback) {
        String value = System.getenv(name);
        return value == null || value.isBlank() ? fallback : value;
    }

    /** Hàng tham chiếu đơn hàng (ref_order) được nạp qua sự kiện order.approved, nên test nạp trực tiếp. */
    protected UUID insertRefOrder(UUID partnerId, UUID branchId, String currency) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO ref_order (id, no, partner_id, branch_id, currency, direction, status) "
                + "VALUES (?, ?, ?, ?, ?, 'EXPORT', 'APPROVED')",
                id, "DH-" + suffix(), partnerId, branchId, currency);
        return id;
    }

    /** Chứng từ thẳng ở trạng thái cho trước; không đi qua API. */
    protected UUID insertDocument(UUID orderId, UUID partnerId, UUID branchId, String status, UUID createdBy,
            UUID submittedBy) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO document (id, no, type, order_id, partner_id, branch_id, status, created_by, "
                + "submitted_by, current_version, updated_by) VALUES (?, ?, 'COMMERCIAL_INVOICE', ?, ?, ?, ?, ?, ?, 1, ?)",
                id, "CI-" + suffix(), orderId, partnerId, branchId, status, createdBy, submittedBy, createdBy);
        return id;
    }

    /** Tệp đã có object_key và sha256 giả; dùng cho test không cần MinIO thật. */
    protected UUID insertFile(UUID documentId, int version, String scanStatus, UUID uploadedBy) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO document_file (id, document_id, version, file_name, object_key, sha256, size_bytes, "
                + "content_type, scan_status, uploaded_by) VALUES (?, ?, ?, 'hoa-don.pdf', ?, ?, 1024, "
                + "'application/pdf', ?, ?)",
                id, documentId, version, "documents/" + documentId + "/v" + version + "/" + id,
                "0".repeat(64), scanStatus, uploadedBy);
        return id;
    }

    protected UUID insertBranch() {
        return UUID.randomUUID();
    }

    /** Lô hàng thẳng ở trạng thái cho trước; không đi qua API (dùng khi test kho và sự kiện). */
    protected UUID insertShipment(UUID orderId, UUID partnerId, UUID branchId, String status) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO shipment (id, no, order_id, branch_id, partner_id, mode, status, created_by, "
                + "updated_by) VALUES (?, ?, ?, ?, ?, 'SEA', ?, ?, ?)",
                id, "SH-" + suffix(), orderId, branchId, partnerId, status, UUID.randomUUID(), UUID.randomUUID());
        return id;
    }

    protected UUID insertContainer(UUID shipmentId, String containerNo, LocalDate gateOut, LocalDate emptyReturned) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO container (id, shipment_id, container_no, gate_out_date, empty_returned_date) "
                + "VALUES (?, ?, ?, ?, ?)", id, shipmentId, containerNo, gateOut, emptyReturned);
        return id;
    }

    protected UUID insertWarehouse(UUID branchId) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO warehouse (id, branch_id, code, name, status, created_by, updated_by) "
                + "VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)",
                id, branchId, "KHO-" + suffix(), "Kho " + suffix(), UUID.randomUUID(), UUID.randomUUID());
        return id;
    }

    /** Số dư tồn kho thẳng vào bảng, không qua movement (dùng để dựng dữ liệu của test phạm vi). */
    protected void insertStockBalance(UUID warehouseId, UUID productId, UUID branchId, String quantity) {
        jdbc.update("INSERT INTO stock_balance (warehouse_id, product_id, branch_id, quantity) VALUES (?, ?, ?, ?)",
                warehouseId, productId, branchId, new java.math.BigDecimal(quantity));
    }

    protected java.math.BigDecimal balanceOf(UUID warehouseId, UUID productId) {
        return jdbc.query("SELECT quantity FROM stock_balance WHERE warehouse_id = ? AND product_id = ?",
                rs -> rs.next() ? rs.getBigDecimal(1) : java.math.BigDecimal.ZERO, warehouseId, productId);
    }

    protected long countMovements(UUID warehouseId) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM stock_movement WHERE warehouse_id = ?", Long.class,
                warehouseId);
        return count == null ? 0 : count;
    }

    protected long countOutbox(String eventType, UUID aggregateId) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM outbox_event WHERE event_type = ? AND key = ?",
                Long.class, eventType, aggregateId.toString());
        return count == null ? 0 : count;
    }

    protected static String suffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    protected long documentVersion(UUID documentId) {
        Long version = jdbc.queryForObject("SELECT version FROM document WHERE id = ?", Long.class, documentId);
        return version == null ? 0 : version;
    }

    protected long countAccessAudit(UUID entityId) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM outbox_event WHERE event_type = 'audit.entry' "
                + "AND payload->'payload'->>'kind' = 'ACCESS' AND payload->'payload'->>'entityId' = ?", Long.class, entityId.toString());
        return count == null ? 0 : count;
    }

    protected long countChangeAudit(UUID entityId, String action) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM outbox_event WHERE event_type = 'audit.entry' "
                + "AND payload->'payload'->>'action' = ? AND payload->'payload'->>'entityId' = ?", Long.class, action,
                entityId.toString());
        return count == null ? 0 : count;
    }

    private static TestTokens newTokens() {
        try {
            return new TestTokens();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
