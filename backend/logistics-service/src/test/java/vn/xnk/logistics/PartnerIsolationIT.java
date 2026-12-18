package vn.xnk.logistics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * FR-025 cho chứng từ và lô hàng: đối tác chỉ xem chứng từ của mình; chứng từ của đối tác khác trả 404 không lộ sự
 * tồn tại; phần nội bộ (lô hàng, ghi chứng từ) trả 403 với token đối tác.
 */
class PartnerIsolationIT extends LogisticsIntegrationTest {

    private static final Set<String> DOI_TAC = PermissionMatrix.load().permissionsOf("DOI_TAC");
    private static final ObjectMapper JSON = new ObjectMapper();

    private UUID partnerA;
    private UUID partnerB;
    private UUID branch;
    private UUID documentOfA;
    private UUID documentOfB;
    private UUID shipmentOfA;
    private String tokenA;

    @BeforeEach
    void fixtures() {
        partnerA = UUID.randomUUID();
        partnerB = UUID.randomUUID();
        branch = insertBranch();
        UUID orderA = insertRefOrder(partnerA, branch, "USD");
        UUID orderB = insertRefOrder(partnerB, branch, "USD");
        UUID creator = UUID.randomUUID();
        documentOfA = insertDocument(orderA, partnerA, branch, "APPROVED", creator, creator);
        documentOfB = insertDocument(orderB, partnerB, branch, "APPROVED", creator, creator);
        shipmentOfA = insertShipment(orderA, partnerA, branch, "BOOKED");
        tokenA = register(partner("sub-" + suffix(), DOI_TAC, partnerA));
    }

    @Test
    void partnerReadsItsOwnDocument() throws Exception {
        mvc.perform(get(API + "/documents/" + documentOfA).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk());
    }

    @Test
    void partnerOpeningAnotherPartnersDocumentGetsNotFoundWithoutLeakingExistence() throws Exception {
        MvcResult foreign = mvc.perform(get(API + "/documents/" + documentOfB)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andReturn();
        MvcResult missing = mvc.perform(get(API + "/documents/" + UUID.randomUUID())
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound())
                .andReturn();

        // "instance" lặp lại đường dẫn người gọi đã gửi, nên chỉ so sánh nội dung lỗi, không so sánh instance.
        assertThat(JSON.readTree(foreign.getResponse().getContentAsString()).path("detail").asString())
                .isEqualTo(JSON.readTree(missing.getResponse().getContentAsString()).path("detail").asString());
        assertThat(JSON.readTree(foreign.getResponse().getContentAsString()).path("code").asString())
                .isEqualTo(JSON.readTree(missing.getResponse().getContentAsString()).path("code").asString());
    }

    @Test
    void documentListContainsOnlyTheOwnPartnersDocuments() throws Exception {
        String body = mvc.perform(get(API + "/documents").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains(documentOfA.toString()).doesNotContain(documentOfB.toString());
    }

    @Test
    void partnerCannotReadShipments() throws Exception {
        mvc.perform(get(API + "/shipments").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
        mvc.perform(get(API + "/shipments/" + shipmentOfA).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void partnerCannotSubmitOrApproveDocuments() throws Exception {
        mvc.perform(post(API + "/documents/" + documentOfA + "/submit")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
        mvc.perform(post(API + "/documents/" + documentOfA + "/approve")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }
}
