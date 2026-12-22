package vn.xnk.master.workflow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import vn.xnk.master.support.MasterIntegrationTest;

class InternalWorkflowRefIT extends MasterIntegrationTest {

    private MvcResult call(String path) throws Exception {
        return mvc.perform(get(path).header("Authorization", "Bearer " + TOKENS.service("platform-service")))
                .andReturn();
    }

    @Test
    void existingBranchesDefaultToVn() throws Exception {
        String code = "WF-" + suffix();
        insertBranch(code);

        String body = call("/internal/workflow-refs/branches").getResponse().getContentAsString();

        assertThat(body).containsPattern("\"code\":\"" + code + "\",\"countryCode\":\"VN\"");
    }

    @Test
    void partnerCountryReturned() throws Exception {
        UUID partner = insertPartner("KR-" + suffix(), "USD");
        jdbc.update("UPDATE partner SET country = 'KR' WHERE id = ?", partner);

        MvcResult result = call("/internal/workflow-refs/partners/" + partner);

        assertThat(result.getResponse().getContentAsString()).isEqualTo("{\"country\":\"KR\"}");
    }

    @Test
    void userTokenIsRejected() throws Exception {
        TestUser user = insertUserWithPermissions("workflow:publish");

        int status = mvc.perform(get("/internal/workflow-refs/branches")
                .header("Authorization", "Bearer " + internalToken(user.sub()))).andReturn().getResponse().getStatus();

        assertThat(status).isEqualTo(403);
    }
}
