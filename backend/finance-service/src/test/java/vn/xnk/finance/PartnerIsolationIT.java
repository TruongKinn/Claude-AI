package vn.xnk.finance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * FR-025 cho tài chính: token đối tác gọi {@code /payments} chỉ thấy thanh toán của đối tác mình. Role DOI_TAC không có
 * {@code finance:view} nên bị 403 trước khi tới phạm vi.
 */
class PartnerIsolationIT extends FinanceIntegrationTest {

    private static final Set<String> DOI_TAC = PermissionMatrix.load().permissionsOf("DOI_TAC");

    private UUID partnerA;
    private UUID partnerB;
    private UUID paymentOfA;
    private UUID paymentOfB;

    @BeforeEach
    void fixtures() {
        partnerA = UUID.randomUUID();
        partnerB = UUID.randomUUID();
        UUID branch = UUID.randomUUID();
        paymentOfA = insertPayment(partnerA, branch);
        paymentOfB = insertPayment(partnerB, branch);
    }

    @Test
    void partnerPaymentListContainsOnlyItsOwnPayments() throws Exception {
        // Quyền finance:view được cấp thêm để kiểm riêng phạm vi đối tác (DOI_TAC mặc định không có quyền này).
        Set<String> withView = Set.of("finance:view");
        String token = register(partner("sub-" + suffix(), withView, partnerA));

        String body = mvc.perform(get(API + "/payments").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains(paymentOfA.toString()).doesNotContain(paymentOfB.toString());
    }

    @Test
    void partnerRoleWithoutFinanceViewIsForbiddenFromPayments() throws Exception {
        String token = register(partner("sub-" + suffix(), DOI_TAC, partnerA));

        mvc.perform(get(API + "/payments").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    private UUID insertPayment(UUID partner, UUID branch) {
        UUID id = UUID.randomUUID();
        UUID actor = UUID.randomUUID();
        jdbc.update("INSERT INTO payment (id, direction, partner_id, branch_id, currency, amount, paid_at, method, "
                + "created_by, updated_by) VALUES (?, 'IN', ?, ?, 'USD', ?, ?, 'MANUAL', ?, ?)",
                id, partner, branch, new BigDecimal("150.0000"), java.sql.Timestamp.from(Instant.now()), actor, actor);
        return id;
    }
}
