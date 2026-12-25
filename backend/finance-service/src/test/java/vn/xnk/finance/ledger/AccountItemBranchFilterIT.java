package vn.xnk.finance.ledger;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.finance.support.FinanceIntegrationTest;

/** US1 tình huống 3, permissions.md mục 4: branchId chỉ thu hẹp trong phạm vi, không bao giờ mở rộng. */
class AccountItemBranchFilterIT extends FinanceIntegrationTest {

    @Test
    void accountItems() throws Exception {
        UUID[] branches = {UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID()};
        String[] items = new String[3];
        for (int i = 0; i < branches.length; i++) {
            items[i] = insertAccountItem("AR", UUID.randomUUID(), branches[i], null, "USD", "100", "100",
                    LocalDate.now(), null, "OPEN").toString();
        }
        String token = register(new AccessContext(UUID.randomUUID(), sub(), Realm.INTERNAL, Set.of("finance:view"),
                Set.of(branches[0], branches[1]), Set.of(), Set.of(), Map.of()));

        list(token, null).andExpect(jsonPath("$.items[*].id", containsInAnyOrder(items[0], items[1])));
        list(token, branches[1]).andExpect(jsonPath("$.items[*].id", contains(items[1])));
        list(token, branches[2]).andExpect(jsonPath("$.items", empty()));
    }

    private ResultActions list(String token, UUID branchId) throws Exception {
        var request = get(API + "/account-items").header("Authorization", "Bearer " + token);
        if (branchId != null) {
            request.param("branchId", branchId.toString());
        }
        return mvc.perform(request).andExpect(status().isOk());
    }
}
