package vn.xnk.trade;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import vn.xnk.trade.support.TradeIntegrationTest;

/** US1 tình huống 3, permissions.md mục 4: branchId chỉ thu hẹp trong phạm vi, không bao giờ mở rộng. */
class BranchFilterIT extends TradeIntegrationTest {

    @Test
    void contractsAndOrders() throws Exception {
        UUID[] branches = {insertBranch(), insertBranch(), insertBranch()};
        UUID partner = insertPartner();
        String[] contracts = new String[3];
        String[] orders = new String[3];
        for (int i = 0; i < branches.length; i++) {
            UUID contract = insertContract(partner, branches[i], "USD", "APPROVED", UUID.randomUUID());
            contracts[i] = contract.toString();
            orders[i] = insertOrder(contract, partner, branches[i], "USD", "APPROVED", UUID.randomUUID()).toString();
        }
        String token = register(
                internalContext("GIAM_DOC_XNK", Set.of(branches[0], branches[1]), Set.of(), Map.of()));

        list(token, "/contracts", null)
                .andExpect(jsonPath("$.items[*].id", containsInAnyOrder(contracts[0], contracts[1])));
        list(token, "/contracts", branches[1]).andExpect(jsonPath("$.items[*].id", contains(contracts[1])));
        list(token, "/contracts", branches[2]).andExpect(jsonPath("$.items", empty()));
        list(token, "/orders", null).andExpect(jsonPath("$.items[*].id", containsInAnyOrder(orders[0], orders[1])));
        list(token, "/orders", branches[1]).andExpect(jsonPath("$.items[*].id", contains(orders[1])));
        list(token, "/orders", branches[2]).andExpect(jsonPath("$.items", empty()));
    }

    private ResultActions list(String token, String path, UUID branchId) throws Exception {
        var request = get(API + path).header("Authorization", "Bearer " + token);
        if (branchId != null) {
            request.param("branchId", branchId.toString());
        }
        return mvc.perform(request).andExpect(status().isOk());
    }
}
