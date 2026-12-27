package vn.xnk.trade.support;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.junit.jupiter.api.BeforeEach;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextClient;
import vn.xnk.common.security.Realm;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestTokens;
import vn.xnk.trade.TradeServiceApplication;
import vn.xnk.trade.contract.ApprovalThresholdClient;

/**
 * Nền cho test tích hợp của trade-service: PostgreSQL, Redis và Kafka dùng chung container (R27), token JWT giả
 * của xnk-common, AccessContext do test nạp (thay cho master-service), và helper dựng dữ liệu bằng JDBC.
 * Relay outbox tắt mặc định; test cần đẩy Kafka tự bật relay thủ công.
 */
@SpringBootTest(classes = TradeServiceApplication.class, properties = {
        "xnk.outbox.relay.enabled=false",
        "spring.kafka.listener.auto-startup=false",
        "xnk.jobs.scheduler-enabled=false",
        "xnk.jobs.supervisor-enabled=false",
        "xnk.rate-limit.enabled=false"})
@AutoConfigureMockMvc
public abstract class TradeIntegrationTest {

    protected static final TestTokens TOKENS = newTokens();
    protected static final PermissionMatrix MATRIX = PermissionMatrix.load();
    protected static final Map<String, AccessContext> CONTEXTS = new ConcurrentHashMap<>();
    protected static final ObjectMapper JSON = new ObjectMapper();
    protected static final String API = "/api/trade/v1";

    @MockitoBean
    protected AccessContextClient accessContextClient;

    @MockitoBean
    protected ApprovalThresholdClient thresholds;

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected JdbcTemplate jdbc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        InfraContainers.registerPostgresAndRedis(registry);
        InfraContainers.registerKafka(registry);
        registry.add("xnk.security.issuers[0].issuer-uri", () -> TestTokens.INTERNAL_ISSUER);
        registry.add("xnk.security.issuers[0].jwk-set-uri", TOKENS::jwkSetUri);
        registry.add("xnk.security.issuers[1].issuer-uri", () -> TestTokens.PARTNER_ISSUER);
        registry.add("xnk.security.issuers[1].jwk-set-uri", TOKENS::jwkSetUri);
        registry.add("xnk.security.master-base-url", () -> "http://localhost:1");
    }

    /** Ngưỡng mẫu: USD từ 100.000 cần Giám đốc XNK; đồng tiền khác chưa có ngưỡng. */
    @BeforeEach
    void stubCollaborators() {
        when(accessContextClient.fetch(anyString())).thenAnswer(inv -> CONTEXTS.get(inv.getArgument(0)));
        when(thresholds.effectiveThreshold(anyString(), any())).thenAnswer(inv -> "USD".equals(inv.getArgument(0))
                ? Optional.of(new BigDecimal("100000")) : Optional.empty());
    }

    /** Người dùng nội bộ với một role của ma trận quyền; phạm vi do test chỉ định. */
    protected static AccessContext internalContext(String role, Set<UUID> branches, Set<String> currencies,
            Map<String, BigDecimal> limits) {
        return new AccessContext(UUID.randomUUID(), "sub-" + UUID.randomUUID(), Realm.INTERNAL,
                MATRIX.permissionsOf(role), branches, Set.of(), currencies, limits);
    }

    /** Đăng ký AccessContext rồi trả Bearer token cho người dùng đó. */
    protected static String register(AccessContext ctx) {
        CONTEXTS.put(ctx.keycloakSub(), ctx);
        return TOKENS.issue(TestTokens.INTERNAL_ISSUER, ctx.keycloakSub());
    }

    /** Người dùng đối tác với đúng quyền của role DOI_TAC, phạm vi là đối tác của người gọi. */
    protected static String registerPartner(UUID partner) {
        AccessContext ctx = new AccessContext(UUID.randomUUID(), "sub-" + UUID.randomUUID(), Realm.PARTNER,
                MATRIX.permissionsOf("DOI_TAC"), Set.of(), Set.of(partner), Set.of(), Map.of());
        CONTEXTS.put(ctx.keycloakSub(), ctx);
        return TOKENS.issue(TestTokens.PARTNER_ISSUER, ctx.keycloakSub());
    }

    protected static String json(Object... keyValues) {
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        for (int i = 0; i < keyValues.length; i += 2) {
            body.put((String) keyValues[i], keyValues[i + 1]);
        }
        try {
            return JSON.writeValueAsString(body);
        } catch (RuntimeException ex) {
            throw new IllegalStateException(ex);
        }
    }

    protected static String contractBody(UUID partner, UUID branch, String currency, String value) {
        return json("partnerId", partner.toString(), "branchId", branch.toString(), "direction", "IMPORT",
                "incoterm", "FOB", "currency", currency, "totalValue", value,
                "signedDate", today().toString(), "validFrom", today().minusDays(1).toString(),
                "validTo", today().plusYears(1).toString());
    }

    protected static String orderBody(UUID contractId, UUID productId) {
        return json("contractId", contractId.toString(), "orderDate", today().toString(),
                "lines", List.of(Map.of("productId", productId.toString(), "quantity", "2", "unitPrice", "10.00")));
    }

    protected static String etag(long version) {
        return "\"" + version + "\"";
    }

    protected static LocalDate today() {
        return LocalDate.now(vn.xnk.common.util.BusinessDates.ZONE);
    }

    protected UUID insertBranch() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO ref_branch (id, code, name, status) VALUES (?, ?, ?, 'ACTIVE')",
                id, "CN-" + suffix(), "Chi nhánh");
        return id;
    }

    protected UUID insertPartner() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO ref_partner (id, code, name, status) VALUES (?, ?, ?, 'ACTIVE')",
                id, "DT-" + suffix(), "Đối tác");
        return id;
    }

    protected UUID insertProduct() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO ref_product (id, sku, name, unit, hs_code, status) VALUES (?, ?, ?, 'KG', '847130', 'ACTIVE')",
                id, "SKU-" + suffix(), "Sản phẩm");
        return id;
    }

    /** Hợp đồng với trạng thái tùy ý, ghi thẳng bảng (đưa dữ liệu về trạng thái cần test). */
    protected UUID insertContract(UUID partner, UUID branch, String currency, String status, UUID submittedBy) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO contract (id, no, partner_id, branch_id, direction, incoterm, currency, total_value,
                    signed_date, valid_from, valid_to, status, submitted_by)
                VALUES (?, ?, ?, ?, 'IMPORT', 'FOB', ?, 1000.0000, ?, ?, ?, ?, ?)
                """, id, "HD-T-" + suffix(), partner, branch, currency, today(), today().minusDays(1),
                today().plusYears(1), status, submittedBy);
        return id;
    }

    protected void insertPendingApproval(UUID contractId, String requiredRole) {
        jdbc.update("""
                INSERT INTO contract_approval (id, contract_id, submission_no, required_role, threshold_snapshot)
                VALUES (?, ?, 1, ?, 100000.0000)
                """, UUID.randomUUID(), contractId, requiredRole);
    }

    protected UUID insertOrder(UUID contractId, UUID partner, UUID branch, String currency, String status,
            UUID submittedBy) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO trade_order (id, no, contract_id, partner_id, branch_id, direction, currency, order_date,
                    total_amount, status, submitted_by)
                VALUES (?, ?, ?, ?, ?, 'IMPORT', ?, ?, 0, ?, ?)
                """, id, "DH-T-" + suffix(), contractId, partner, branch, currency, today(), status, submittedBy);
        return id;
    }

    protected void insertPaymentTerm(UUID contractId, int seq, String percent, String trigger, int days) {
        jdbc.update("""
                INSERT INTO contract_payment_term (contract_id, seq, percent, trigger_event, days)
                VALUES (?, ?, ?, ?, ?)
                """, contractId, seq, new BigDecimal(percent), trigger, days);
    }

    /** L/C với trạng thái tùy ý, ghi thẳng bảng; đối tác, chi nhánh, đồng tiền chép từ hợp đồng. */
    protected UUID insertLc(UUID contractId, UUID orderId, String status, LocalDate latestShipment, LocalDate expiry,
            LocalDate shipped) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO letter_of_credit (id, lc_no, contract_id, contract_no, order_id, partner_id, branch_id,
                    direction, issuing_bank, currency, amount, issue_date, expiry_date, latest_shipment_date,
                    shipped_date, status)
                SELECT ?, ?, c.id, c.no, ?, c.partner_id, c.branch_id, c.direction, 'Ngân hàng', c.currency,
                    '5000.0000', ?, ?, ?, ?, ?
                FROM contract c WHERE c.id = ?
                """, id, "LC-T-" + suffix(), orderId, latestShipment.minusDays(60), expiry, latestShipment, shipped,
                status, contractId);
        return id;
    }

    /** Envelope mới nhất của một loại sự kiện trong outbox cho một thực thể. */
    protected String outboxEvent(String eventType, UUID aggregateId) {
        return jdbc.queryForObject("SELECT payload::text FROM outbox_event WHERE event_type = ? AND key = ? "
                + "ORDER BY seq DESC LIMIT 1", String.class, eventType, aggregateId.toString());
    }

    protected long versionOf(String table, UUID id) {
        Long version = jdbc.queryForObject("SELECT version FROM " + table + " WHERE id = ?", Long.class, id);
        return version == null ? 0 : version;
    }

    protected long count(String sql, Object... args) {
        Long n = jdbc.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }

    protected static String suffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private static TestTokens newTokens() {
        try {
            return new TestTokens();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
