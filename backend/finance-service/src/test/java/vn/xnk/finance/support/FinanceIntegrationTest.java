package vn.xnk.finance.support;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import vn.xnk.common.crypto.CryptoRuntime;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextCache;
import vn.xnk.common.security.Realm;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestTokens;
import vn.xnk.finance.FinanceServiceApplication;

/**
 * Nền cho test tích hợp của finance-service: PostgreSQL dùng chung container (R27), JWT hai realm qua JWKS cục bộ,
 * và {@link AccessContextCache} được thay bằng bản đệm trong bộ nhớ. Dữ liệu tham chiếu được chèn bằng JDBC vì
 * các sự kiện nguồn (đơn, lô hàng, biểu thuế) không đi qua test này.
 */
@SpringBootTest(classes = FinanceServiceApplication.class, properties = {
        "xnk.outbox.relay.enabled=false",
        "xnk.access-context.listener.enabled=false",
        "xnk.rate-limit.enabled=false",
        "xnk.jobs.scheduler-enabled=false",
        "xnk.jobs.supervisor-enabled=false",
        "spring.kafka.listener.auto-startup=false"})
@AutoConfigureMockMvc
public abstract class FinanceIntegrationTest {

    protected static final String API = "/api/finance/v1";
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
        // RateLimitConfig mở kết nối Redis khi khởi động (R23), giống các service khác.
        GenericContainer<?> redis = InfraContainers.redis();
        registry.add("spring.data.redis.host", redis::getHost);
        registry.add("spring.data.redis.port", () -> redis.getMappedPort(6379));
        registry.add("xnk.security.issuers[0].issuer-uri", () -> TestTokens.INTERNAL_ISSUER);
        registry.add("xnk.security.issuers[0].jwk-set-uri", TOKENS::jwkSetUri);
        registry.add("xnk.security.issuers[1].issuer-uri", () -> TestTokens.PARTNER_ISSUER);
        registry.add("xnk.security.issuers[1].jwk-set-uri", TOKENS::jwkSetUri);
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

    protected static String suffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    /** Đơn đã duyệt trong bản sao tham chiếu (ref_order), dựng trực tiếp. */
    protected UUID insertRefOrder(String no, UUID partnerId, UUID branchId, String currency, String direction) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO ref_order (id, no, partner_id, branch_id, currency, direction, status) "
                + "VALUES (?, ?, ?, ?, ?, ?, 'APPROVED')", id, no, partnerId, branchId, currency, direction);
        return id;
    }

    /** Tỷ giá ngày. Nguồn đặt riêng để không trùng khóa duy nhất (currency, rate_date, source). */
    protected UUID insertExchangeRate(String currency, LocalDate date, String rateToBase, boolean carriedOver) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO exchange_rate (id, currency, rate_date, rate_to_base, base_currency, source, "
                + "is_carried_over, is_manual, fetched_at) VALUES (?, ?, ?, ?, 'VND', ?, ?, ?, ?)",
                id, currency, date, encrypted(rateToBase, 8), "TEST-" + suffix(), carriedOver, !carriedOver,
                java.sql.Timestamp.from(Instant.now()));
        return id;
    }

    /** Công nợ AR hoặc AP ở trạng thái cho trước; không đi qua API. */
    protected UUID insertAccountItem(String kind, UUID partnerId, UUID branchId, UUID orderId, String currency,
            String original, String outstanding, LocalDate txnDate, UUID rateId, String status) {
        UUID id = UUID.randomUUID();
        insertAccountItemWithId(id, kind, partnerId, branchId, orderId, currency, original, outstanding, txnDate,
                rateId, status);
        return id;
    }

    protected void insertAccountItemWithId(UUID id, String kind, UUID partnerId, UUID branchId, UUID orderId,
            String currency, String original, String outstanding, LocalDate txnDate, UUID rateId, String status) {
        jdbc.update("INSERT INTO account_item (id, kind, partner_id, branch_id, order_id, currency, original_amount, "
                + "outstanding_amount, txn_date, rate_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                id, kind, partnerId, branchId, orderId, currency, encrypted(original, 4),
                encrypted(outstanding, 4), txnDate, rateId, status);
    }

    /** Bản mã của một số tiền, đúng như converter ghi xuống DB (cột tiền đã mã hóa). */
    protected static String encrypted(String value, int scale) {
        return CryptoRuntime.cipher().encryptDecimal(new BigDecimal(value), scale);
    }

    /** Giải mã một giá trị đọc thẳng từ cột tiền (chuỗi mã hóa). */
    protected static BigDecimal dec(Object stored) {
        return CryptoRuntime.cipher().decryptDecimal((String) stored);
    }

    /** Biểu thuế trong bản sao tham chiếu (ref_tax_rate). */
    protected UUID insertRefTaxRate(String hsCode, String taxType, String rate, LocalDate from, LocalDate to) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO ref_tax_rate (id, hs_code, tax_type, rate, effective_from, effective_to) "
                + "VALUES (?, ?, ?, ?, ?, ?)", id, hsCode, taxType, encrypted(rate, 6), from, to);
        return id;
    }

    protected long count(String sql, Object... args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0 : value;
    }

    private static TestTokens newTokens() {
        try {
            return new TestTokens();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
