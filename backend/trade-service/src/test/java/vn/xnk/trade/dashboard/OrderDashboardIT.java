package vn.xnk.trade.dashboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.testsupport.TestTokens;
import vn.xnk.trade.support.TradeIntegrationTest;

/** Số đơn và hợp đồng theo trạng thái cho bảng điều khiển: đúng số, đúng phạm vi chi nhánh, đối tác, đồng tiền và quyền. */
class OrderDashboardIT extends TradeIntegrationTest {

    private static final String URL = API + "/dashboards/orders-by-status";

    private UUID branchA;
    private UUID branchB;
    private UUID partnerA;
    private UUID partnerB;

    @BeforeEach
    void fixtures() {
        branchA = insertBranch();
        branchB = insertBranch();
        partnerA = insertPartner();
        partnerB = insertPartner();
        UUID usdA = insertContract(partnerA, branchA, "USD", "APPROVED", null);
        UUID eurA = insertContract(partnerA, branchA, "EUR", "APPROVED", null);
        UUID usdB = insertContract(partnerB, branchB, "USD", "APPROVED", null);
        insertOrder(usdA, partnerA, branchA, "USD", "DRAFT", null);
        insertOrder(usdA, partnerA, branchA, "USD", "DRAFT", null);
        insertOrder(usdA, partnerA, branchA, "USD", "APPROVED", null);
        insertOrder(eurA, partnerA, branchA, "EUR", "APPROVED", null);
        insertOrder(usdB, partnerB, branchB, "USD", "SUBMITTED", null);
    }

    @Test
    void countsOrdersByStatusWithinBranchScopeAndListsEveryStatus() throws Exception {
        String token = register(internalContext("NV_KINH_DOANH", Set.of(branchA), Set.of(), Map.of()));

        JsonNode body = call(token);

        assertThat(body.path("total").asLong()).isEqualTo(4);
        assertThat(countOf(body.path("items"), "DRAFT")).isEqualTo(2);
        assertThat(countOf(body.path("items"), "APPROVED")).isEqualTo(2);
        assertThat(countOf(body.path("items"), "SUBMITTED")).isZero();
        assertThat(body.path("items")).hasSize(7);
        assertThat(body.path("items").get(0).path("status").asString()).isEqualTo("DRAFT");
    }

    @Test
    void currencyScopeNarrowsTheCounts() throws Exception {
        String token = register(internalContext("NV_KINH_DOANH", Set.of(branchA), Set.of("EUR"), Map.of()));

        JsonNode body = call(token);

        assertThat(body.path("total").asLong()).isEqualTo(1);
        assertThat(countOf(body.path("items"), "APPROVED")).isEqualTo(1);
        assertThat(countOf(body.path("items"), "DRAFT")).isZero();
    }

    @Test
    void userWithoutMatchingBranchSeesNothing() throws Exception {
        String token = register(internalContext("NV_KINH_DOANH", Set.of(UUID.randomUUID()), Set.of(), Map.of()));

        JsonNode body = call(token);

        assertThat(body.path("total").asLong()).isZero();
        assertThat(countOf(body.path("contracts"), "APPROVED")).isZero();
    }

    @Test
    void partnerSeesOnlyItsOwnOrders() throws Exception {
        String sub = "sub-" + suffix();
        CONTEXTS.put(sub, new AccessContext(UUID.randomUUID(), sub, Realm.PARTNER,
                MATRIX.permissionsOf("DOI_TAC"), Set.of(), Set.of(partnerB), Set.of(), Map.of()));
        String token = TOKENS.issue(TestTokens.PARTNER_ISSUER, sub);

        JsonNode body = call(token);

        assertThat(body.path("total").asLong()).isEqualTo(1);
        assertThat(countOf(body.path("items"), "SUBMITTED")).isEqualTo(1);
    }

    @Test
    void contractsAreCountedInScopeForRolesWithContractRead() throws Exception {
        String token = register(internalContext("NV_KINH_DOANH", Set.of(branchA), Set.of(), Map.of()));

        JsonNode contracts = call(token).path("contracts");

        assertThat(contracts).hasSize(6);
        assertThat(countOf(contracts, "APPROVED")).isEqualTo(2);
    }

    @Test
    void contractsAreEmptyWithoutContractRead() throws Exception {
        String token = register(internalContext("THU_KHO", Set.of(branchA), Set.of(), Map.of()));

        JsonNode body = call(token);

        assertThat(body.path("contracts")).isEmpty();
        assertThat(body.path("total").asLong()).isEqualTo(4);
    }

    @Test
    void roleWithoutOrderReadIsForbidden() throws Exception {
        String token = register(internalContext("HAI_QUAN_XEM", Set.of(branchA), Set.of(), Map.of()));

        mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void anonymousCallerIsRejected() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
    }

    private JsonNode call(String token) throws Exception {
        String json = mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JSON.readTree(json);
    }

    private static long countOf(JsonNode items, String status) {
        for (JsonNode item : items) {
            if (status.equals(item.path("status").asString())) {
                return item.path("count").asLong();
            }
        }
        throw new AssertionError("Thiếu trạng thái " + status + " trong " + items);
    }
}
