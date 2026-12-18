package vn.xnk.master.scope;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.xnk.master.support.MasterIntegrationTest;

/**
 * Phạm vi dữ liệu (FR-017): người dùng nội bộ chỉ thấy chi nhánh, đối tác và đồng tiền trong phạm vi được gán;
 * đối tác ngoài phạm vi trả 404 (không lộ sự tồn tại), và thiếu quyền ghi trả 403.
 */
class ScopeEnforcementIT extends MasterIntegrationTest {

    private String sub;
    private UUID partnerA;
    private UUID partnerB;
    private UUID branchHn;
    private UUID branchHcm;

    @BeforeEach
    void setUp() {
        String s = suffix();
        branchHn = insertBranch("HN-" + s);
        branchHcm = insertBranch("HCM-" + s);
        partnerA = insertPartner("A-" + s, "USD");
        partnerB = insertPartner("B-" + s, "JPY");
        TestUser kd = insertUser("NV_KINH_DOANH", "INTERNAL", null);
        addScope(kd, "BRANCH", branchHn.toString());
        addScope(kd, "PARTNER", partnerA.toString());
        addScope(kd, "CURRENCY", "USD");
        sub = kd.sub();
    }

    @Test
    void partnerListShowsOnlyPartnersInScope() throws Exception {
        mvc.perform(get("/api/master/v1/partners").header("Authorization", "Bearer " + internalToken(sub)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id", everyItem(not(partnerB.toString()))))
                .andExpect(jsonPath("$.items[*].id", hasItem(partnerA.toString())));
    }

    @Test
    void partnerOutsideScopeIsNotFound() throws Exception {
        mvc.perform(get("/api/master/v1/partners/" + partnerB).header("Authorization",
                        "Bearer " + internalToken(sub)))
                .andExpect(status().isNotFound());
    }

    @Test
    void branchListIsLimitedToAssignedBranches() throws Exception {
        mvc.perform(get("/api/master/v1/branches").header("Authorization", "Bearer " + internalToken(sub)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id", everyItem(not(branchHcm.toString()))))
                .andExpect(jsonPath("$.items[*].id", hasItem(branchHn.toString())));
    }

    @Test
    void currencyListIsLimitedToAssignedCurrencies() throws Exception {
        mvc.perform(get("/api/master/v1/currencies").header("Authorization", "Bearer " + internalToken(sub)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].code", everyItem(org.hamcrest.Matchers.is("USD"))))
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void writeWithoutPermissionIsForbidden() throws Exception {
        mvc.perform(patch("/api/master/v1/partners/" + partnerA)
                        .header("Authorization", "Bearer " + internalToken(sub))
                        .header("If-Match", "\"0\"")
                        .contentType("application/json")
                        .content("{\"code\":\"A\",\"name\":\"X\",\"country\":\"VN\",\"type\":\"SUPPLIER\"}"))
                .andExpect(status().isForbidden());
    }
}
