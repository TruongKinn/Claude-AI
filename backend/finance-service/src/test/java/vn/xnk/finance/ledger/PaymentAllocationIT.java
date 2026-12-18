package vn.xnk.finance.ledger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * Ghi thanh toán và phân bổ vào công nợ (FR-022, data-model.md mục 4): OPEN sang PARTIAL sang SETTLED, và tổng phân
 * bổ của một khoản thanh toán không vượt số tiền thanh toán (422, không ghi gì).
 */
class PaymentAllocationIT extends FinanceIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void openBecomesPartialThenSettledAsPaymentsAreAllocated() throws Exception {
        Fixture fx = new Fixture("100.00");

        recordPayment(fx, "IN", "40.00", List.of(allocation(fx.item, "40.00")))
                .andExpect(status().isCreated());
        assertThat(state(fx.item)).isEqualTo("PARTIAL:60.00");

        recordPayment(fx, "IN", "60.00", List.of(allocation(fx.item, "60.00")))
                .andExpect(status().isCreated());
        assertThat(state(fx.item)).isEqualTo("SETTLED:0.00");
    }

    @Test
    void allocationsCannotExceedThePaymentAmountAndNothingIsWritten() throws Exception {
        Fixture fx = new Fixture("100.00");

        recordPayment(fx, "IN", "50.00", List.of(allocation(fx.item, "40.00"), allocation(fx.item, "30.00")))
                .andExpect(status().isUnprocessableEntity());

        assertThat(state(fx.item)).isEqualTo("OPEN:100.00");
        assertThat(count("SELECT COUNT(*) FROM payment WHERE partner_id = ?", fx.partner)).isZero();
        assertThat(count("SELECT COUNT(*) FROM payment_allocation WHERE account_item_id = ?", fx.item)).isZero();
    }

    @Test
    void allocationCannotExceedTheOutstandingAmount() throws Exception {
        Fixture fx = new Fixture("100.00");

        recordPayment(fx, "IN", "150.00", List.of(allocation(fx.item, "150.00")))
                .andExpect(status().isUnprocessableEntity());

        assertThat(state(fx.item)).isEqualTo("OPEN:100.00");
    }

    @Test
    void eachAllocationStoresTheRateOfThePaymentDate() throws Exception {
        Fixture fx = new Fixture("100.00");

        recordPayment(fx, "IN", "10.00", List.of(allocation(fx.item, "10.00")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.method").value("MANUAL"));

        assertThat(count("SELECT COUNT(*) FROM payment_allocation WHERE account_item_id = ? AND rate_id = ?",
                fx.item, fx.rateId)).isEqualTo(1L);
    }

    private org.springframework.test.web.servlet.ResultActions recordPayment(Fixture fx, String direction,
            String amount, List<Map<String, Object>> allocations) throws Exception {
        Map<String, Object> body = Map.of(
                "direction", direction,
                "partnerId", fx.partner.toString(),
                "branchId", fx.branch.toString(),
                "currency", "USD",
                "amount", amount,
                "paidAt", Instant.now().toString(),
                "allocations", allocations);
        return mvc.perform(post(API + "/payments")
                .header("Authorization", "Bearer " + fx.token)
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType("application/json")
                .content(JSON.writeValueAsString(body)));
    }

    private static Map<String, Object> allocation(UUID item, String amount) {
        return Map.of("accountItemId", item.toString(), "amount", amount);
    }

    private String state(UUID item) {
        Map<String, Object> row = jdbc.queryForMap(
                "SELECT status, outstanding_amount FROM account_item WHERE id = ?", item);
        return row.get("status") + ":" + ((java.math.BigDecimal) row.get("outstanding_amount")).setScale(2);
    }

    /** Một khoản phải thu USD mở, một đối tác, một chi nhánh, và tỷ giá USD của ngày nghiệp vụ hôm nay. */
    private final class Fixture {
        final UUID branch = UUID.randomUUID();
        final UUID partner = UUID.randomUUID();
        final UUID item;
        final UUID rateId;
        final String token;

        Fixture(String original) {
            LocalDate today = LocalDate.now(BusinessDates.ZONE);
            rateId = insertExchangeRate("USD", today, "25000", false);
            item = insertAccountItem("AR", partner, branch, null, "USD", original, original, today, rateId, "OPEN");
            token = register(internal(sub(), Set.of("payment:record", "finance:view"), branch));
        }
    }
}
