package vn.xnk.finance.dashboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.support.FinanceIntegrationTest;

/** Công nợ đến hạn: phân nhóm không chồng nhau, tách theo đồng tiền, đúng phạm vi và đúng quyền. */
class ReceivablesDueDashboardIT extends FinanceIntegrationTest {

    private static final String URL = API + "/dashboards/receivables-due";
    private static final PermissionMatrix MATRIX = PermissionMatrix.load();
    private static final ObjectMapper JSON = new ObjectMapper();

    private UUID branchA;
    private UUID branchB;
    private UUID partnerA;
    private LocalDate today;

    @BeforeEach
    void fixtures() {
        today = BusinessDates.businessDate(java.time.Instant.now());
        branchA = UUID.randomUUID();
        branchB = UUID.randomUUID();
        partnerA = UUID.randomUUID();
        UUID partnerB = UUID.randomUUID();
        // Chi nhánh A
        due("AR", partnerA, branchA, "USD", "100", "OPEN", today.minusDays(1));      // quá hạn
        due("AR", partnerA, branchA, "USD", "50", "PARTIAL", today.minusDays(40));   // quá hạn
        due("AR", partnerA, branchA, "EUR", "70", "OPEN", today);                    // 7 ngày (biên đầu)
        due("AR", partnerA, branchA, "USD", "30", "OPEN", today.plusDays(7));        // 7 ngày (biên cuối)
        due("AR", partnerA, branchA, "USD", "20", "OPEN", today.plusDays(8));        // 30 ngày (biên đầu)
        due("AR", partnerA, branchA, "USD", "10", "OPEN", today.plusDays(30));       // 30 ngày (biên cuối)
        due("AR", partnerA, branchA, "USD", "99", "OPEN", today.plusDays(31));       // ngoài khoảng
        due("AR", partnerA, branchA, "USD", "5", "SETTLED", today.minusDays(3));     // đã tất toán
        due("AP", partnerA, branchA, "USD", "400", "OPEN", today.minusDays(2));      // phải trả
        due("AR", partnerA, branchA, "USD", "11", "OPEN", null);                     // chưa có hạn
        // Chi nhánh B
        due("AR", partnerB, branchB, "USD", "1000", "OPEN", today.minusDays(5));
    }

    @Test
    void groupsOutstandingByBucketKindAndCurrencyWithinBranchScope() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("KE_TOAN"), branchA));

        JsonNode body = call(token);

        assertThat(body.path("asOf").asString()).isEqualTo(today.toString());
        assertThat(body.path("withoutDueDate").asLong()).isEqualTo(1);
        assertThat(amount(body, "AR", "OVERDUE", "USD")).isEqualByComparingTo("150");
        assertThat(count(body, "AR", "OVERDUE", "USD")).isEqualTo(2);
        assertThat(amount(body, "AR", "DUE_7D", "EUR")).isEqualByComparingTo("70");
        assertThat(amount(body, "AR", "DUE_7D", "USD")).isEqualByComparingTo("30");
        assertThat(amount(body, "AR", "DUE_30D", "USD")).isEqualByComparingTo("30");
        assertThat(amount(body, "AP", "OVERDUE", "USD")).isEqualByComparingTo("400");
        // Không lẫn khoản của chi nhánh B, khoản tất toán hay khoản xa hơn 30 ngày.
        assertThat(body.path("items")).hasSize(5);
    }

    @Test
    void currencyScopeHidesOtherCurrencies() throws Exception {
        AccessContext ctx = new AccessContext(UUID.randomUUID(), sub(), Realm.INTERNAL,
                MATRIX.permissionsOf("KE_TOAN"), Set.of(branchA), Set.of(), Set.of("EUR"), Map.of());
        String token = register(ctx);

        JsonNode body = call(token);

        assertThat(body.path("items")).hasSize(1);
        assertThat(body.path("items").get(0).path("currency").asString()).isEqualTo("EUR");
    }

    @Test
    void partnerWithFinanceViewSeesOnlyItsOwnItems() throws Exception {
        String token = register(partner(sub(), Set.of("finance:view"), UUID.randomUUID()));

        assertThat(call(token).path("items")).isEmpty();
    }

    @Test
    void roleWithoutFinanceViewIsForbidden() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("NV_KINH_DOANH"), branchA));

        mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    private void due(String kind, UUID partner, UUID branch, String currency, String outstanding, String status,
            LocalDate dueDate) {
        UUID id = insertAccountItem(kind, partner, branch, null, currency, "1000", outstanding, today, null, status);
        jdbc.update("UPDATE account_item SET due_date = ? WHERE id = ?", dueDate, id);
    }

    private JsonNode call(String token) throws Exception {
        String json = mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JSON.readTree(json);
    }

    private static JsonNode row(JsonNode body, String kind, String bucket, String currency) {
        for (JsonNode item : body.path("items")) {
            if (kind.equals(item.path("kind").asString()) && bucket.equals(item.path("bucket").asString())
                    && currency.equals(item.path("currency").asString())) {
                return item;
            }
        }
        throw new AssertionError("Thiếu dòng " + kind + "/" + bucket + "/" + currency + " trong " + body);
    }

    private static BigDecimal amount(JsonNode body, String kind, String bucket, String currency) {
        return new BigDecimal(row(body, kind, bucket, currency).path("outstandingAmount").asString());
    }

    private static long count(JsonNode body, String kind, String bucket, String currency) {
        return row(body, kind, bucket, currency).path("count").asLong();
    }
}
