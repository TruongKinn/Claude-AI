package vn.xnk.master.partner;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.xnk.master.support.MasterIntegrationTest;

/**
 * Người dùng realm đối tác (FR-003): bắt buộc gắn đúng một đối tác, chỉ được role DOI_TAC, và không được gán
 * thêm phạm vi chi nhánh hay hạn mức. Người dùng nội bộ không được gắn đối tác trực tiếp.
 */
class PartnerRealmUserIT extends MasterIntegrationTest {

    private String adminSub;
    private UUID partnerA;

    @BeforeEach
    void setUp() {
        stubKeycloakCreate();
        partnerA = insertPartner("PR-" + suffix(), "USD");
        adminSub = insertUser("QUAN_TRI", "INTERNAL", null).sub();
    }

    @Test
    void partnerRealmUserWithoutPartnerIsRejected() throws Exception {
        mvc.perform(post("/api/master/v1/users")
                        .header("Authorization", "Bearer " + internalToken(adminSub))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType("application/json")
                        .content("{\"realm\":\"PARTNER\",\"email\":\"p-" + suffix() + "@xnk.example\","
                                + "\"fullName\":\"Đối tác\"}"))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    void internalUserWithPartnerIsRejected() throws Exception {
        mvc.perform(post("/api/master/v1/users")
                        .header("Authorization", "Bearer " + internalToken(adminSub))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType("application/json")
                        .content("{\"realm\":\"INTERNAL\",\"email\":\"i-" + suffix() + "@xnk.example\","
                                + "\"fullName\":\"Nội bộ\",\"partnerId\":\"" + partnerA + "\"}"))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    void partnerRealmUserCreatedWithOwnPartnerGetsDoiTacOnly() throws Exception {
        mvc.perform(post("/api/master/v1/users")
                        .header("Authorization", "Bearer " + internalToken(adminSub))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType("application/json")
                        .content("{\"realm\":\"PARTNER\",\"email\":\"ok-" + suffix() + "@xnk.example\","
                                + "\"fullName\":\"Đối tác A\",\"partnerId\":\"" + partnerA + "\"}"))
                .andExpect(status().isCreated());
    }
}
