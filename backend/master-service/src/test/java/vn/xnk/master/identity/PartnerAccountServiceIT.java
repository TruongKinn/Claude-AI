package vn.xnk.master.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.support.MasterIntegrationTest;

/**
 * FR-001, FR-024, R6: tài khoản cổng được tạo trong realm {@code xnk-partner}, chỉ có role DOI_TAC, phạm vi đối tác
 * bằng đúng {@code user_account.partner_id}, và email mời do Keycloak gửi. Backend không lưu mật khẩu.
 */
class PartnerAccountServiceIT extends MasterIntegrationTest {

    @Autowired
    private PartnerAccountService service;

    @Autowired
    private AccessContextService access;

    private UUID partner;

    @BeforeEach
    void setUp() {
        stubKeycloakCreate();
        partner = insertPartner("PA-" + suffix(), "USD");
    }

    @Test
    void inviteCreatesPartnerRealmAccountScopedToItsPartner() {
        String email = "doitac-" + suffix() + "@partner.example";

        UUID id = service.invite(UUID.randomUUID(), partner, email, "Đối tác A", "en");

        verify(keycloak).createAccount(eq("xnk-partner"), eq(email), eq("Đối tác A"));
        Map<String, Object> row = jdbc.queryForMap(
                "SELECT realm, partner_id, status, keycloak_sub FROM user_account WHERE id = ?", id);
        assertThat(row.get("realm")).hasToString("PARTNER");
        assertThat(row.get("partner_id")).isEqualTo(partner);
        assertThat(row.get("status")).hasToString("ACTIVE");

        List<String> roles = jdbc.queryForList(
                "SELECT r.code FROM user_role ur JOIN role r ON r.id = ur.role_id WHERE ur.user_id = ?",
                String.class, id);
        assertThat(roles).containsExactly("DOI_TAC");

        AccessContext ctx = access.accessContextBySub(row.get("keycloak_sub").toString()).orElseThrow();
        assertThat(ctx.realm()).isEqualTo(Realm.PARTNER);
        assertThat(ctx.partnerIds()).containsExactly(partner);
        assertThat(ctx.branchIds()).isEmpty();
        assertThat(ctx.permissions()).contains("order:read").doesNotContain("order:create", "user:manage");
    }

    @Test
    void unknownPartnerIsRejectedBeforeKeycloakIsCalled() {
        assertThatThrownBy(() -> service.invite(UUID.randomUUID(), UUID.randomUUID(),
                "x-" + suffix() + "@partner.example", "Đối tác ma", "en"))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.VALIDATION_ERROR));

        verify(keycloak, never()).createAccount(anyString(), anyString(), anyString());
    }

    @Test
    void noPasswordColumnExistsForPartnerAccounts() {
        Long passwordColumns = jdbc.queryForObject(
                "SELECT count(*) FROM information_schema.columns WHERE table_name = 'user_account' "
                        + "AND column_name LIKE '%password%'", Long.class);

        assertThat(passwordColumns).isZero();
    }
}
