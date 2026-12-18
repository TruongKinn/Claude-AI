package vn.xnk.master.support;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.master.MasterServiceApplication;
import vn.xnk.master.identity.KeycloakAdminClient;

/**
 * Nền cho test tích hợp của master-service: PostgreSQL và Redis dùng chung container (R27), JWT hai realm,
 * Keycloak Admin được thay bằng mock, và helper dựng dữ liệu bằng JDBC. Mỗi test dùng mã và sub ngẫu nhiên nên
 * không phụ thuộc thứ tự chạy trên cùng cơ sở dữ liệu.
 */
@SpringBootTest(classes = MasterServiceApplication.class, properties = {
        "xnk.outbox.relay.enabled=false",
        "xnk.access-context.listener.enabled=false",
        "xnk.rate-limit.enabled=false",
        "spring.kafka.listener.auto-startup=false"})
@AutoConfigureMockMvc
public abstract class MasterIntegrationTest {

    protected static final MasterTestTokens TOKENS = newTokens();
    protected static final String PARTNER_KEY = Base64.getEncoder().encodeToString(new byte[32]);

    @MockitoBean
    protected KeycloakAdminClient keycloak;

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected JdbcTemplate jdbc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        InfraContainers.registerPostgresAndRedis(registry);
        registry.add("xnk.security.issuers[0].issuer-uri", () -> MasterTestTokens.INTERNAL_ISSUER);
        registry.add("xnk.security.issuers[0].jwk-set-uri", TOKENS::jwkSetUri);
        registry.add("xnk.security.issuers[1].issuer-uri", () -> MasterTestTokens.PARTNER_ISSUER);
        registry.add("xnk.security.issuers[1].jwk-set-uri", TOKENS::jwkSetUri);
        registry.add("xnk.master.partner-encryption-key", () -> PARTNER_KEY);
        registry.add("xnk.master.keycloak.admin-client-secret", () -> "test-secret");
        registry.add("xnk.master.keycloak.base-url", () -> "http://localhost:1");
    }

    /** Mỗi lần gọi Keycloak tạo tài khoản trả một sub mới. */
    protected void stubKeycloakCreate() {
        when(keycloak.createAccount(anyString(), anyString(), anyString()))
                .thenAnswer(inv -> "kc-" + UUID.randomUUID());
    }

    protected static String suffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    protected static String internalToken(String sub) {
        return TOKENS.user(MasterTestTokens.INTERNAL_ISSUER, sub);
    }

    protected static String partnerToken(String sub) {
        return TOKENS.user(MasterTestTokens.PARTNER_ISSUER, sub);
    }

    protected UUID insertBranch(String code) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO branch (id, code, name, timezone, status) VALUES (?, ?, ?, 'Asia/Ho_Chi_Minh', 'ACTIVE')",
                id, code, "Chi nhánh " + code);
        return id;
    }

    protected UUID insertPartner(String code, String currency) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO partner (id, code, name, country, type, default_currency, status) "
                + "VALUES (?, ?, ?, 'VN', 'SUPPLIER', ?, 'ACTIVE')", id, code, "Đối tác " + code, currency);
        return id;
    }

    protected String insertHsCode(String code) {
        jdbc.update("INSERT INTO hs_code (id, code, description) VALUES (?, ?, ?)", UUID.randomUUID(), code,
                "Mã HS " + code);
        return code;
    }

    protected UUID insertProduct(String sku, String hsCode) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO product (id, sku, name, unit, hs_code, status) VALUES (?, ?, ?, 'KG', ?, 'ACTIVE')",
                id, sku, "Sản phẩm " + sku, hsCode);
        return id;
    }

    /** Người dùng nội bộ hoặc đối tác với một role. Trả sub Keycloak và id. */
    protected TestUser insertUser(String role, String realm, UUID partnerId) {
        UUID id = UUID.randomUUID();
        String sub = "sub-" + suffix();
        jdbc.update("INSERT INTO user_account (id, keycloak_sub, realm, email, full_name, locale, status, partner_id) "
                + "VALUES (?, ?, ?, ?, ?, 'vi', 'ACTIVE', ?)",
                id, sub, realm, sub + "@xnk.example", "Người dùng " + role, partnerId);
        jdbc.update("INSERT INTO user_role (user_id, role_id) SELECT ?, id FROM role WHERE code = ?", id, role);
        return new TestUser(id, sub);
    }

    /**
     * Người dùng nội bộ có một role riêng gồm đúng các quyền đã cho. Không truyền quyền nào thì role rỗng
     * (người dùng không có quyền nào).
     */
    protected TestUser insertUserWithPermissions(String... permissionCodes) {
        String roleCode = "TEST_" + suffix().toUpperCase(java.util.Locale.ROOT);
        jdbc.update("INSERT INTO role (id, code, name, realm) VALUES (?, ?, ?, 'INTERNAL')",
                UUID.randomUUID(), roleCode, "Vai trò thử " + roleCode);
        for (String permission : permissionCodes) {
            jdbc.update("INSERT INTO role_permission (role_id, permission_id) "
                    + "SELECT r.id, p.id FROM role r, permission p WHERE r.code = ? AND p.code = ?",
                    roleCode, permission);
        }
        return insertUser(roleCode, "INTERNAL", null);
    }

    protected void addScope(TestUser user, String type, String value) {
        jdbc.update("INSERT INTO user_scope (id, user_id, scope_type, scope_value) VALUES (?, ?, ?, ?)",
                UUID.randomUUID(), user.id(), type, value);
    }

    protected long versionOf(String table, UUID id) {
        Long version = jdbc.queryForObject("SELECT version FROM " + table + " WHERE id = ?", Long.class, id);
        return version == null ? 0 : version;
    }

    /** Hàng mã của người dùng với một role nội bộ nằm đúng phạm vi HN và HCM. */
    protected TestUser internalUserWithRole(String role, List<UUID> branches) {
        TestUser user = insertUser(role, "INTERNAL", null);
        for (UUID branch : branches) {
            addScope(user, "BRANCH", branch.toString());
        }
        return user;
    }

    public record TestUser(UUID id, String sub) {
    }


    private static MasterTestTokens newTokens() {
        try {
            return new MasterTestTokens();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

}
