package vn.xnk.trade;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.testsupport.TestTokens;
import vn.xnk.trade.support.TradeIntegrationTest;

/**
 * FR-025: đối tác A chỉ thấy đơn của chính mình. Mở đơn của đối tác B trả 404 giống hệt đơn không tồn tại
 * (không lộ sự tồn tại); gọi API ghi nội bộ bằng token đối tác trả 403.
 */
class PartnerIsolationIT extends TradeIntegrationTest {

    private UUID partnerA;
    private UUID partnerB;
    private UUID branch;
    private UUID orderOfA;
    private UUID orderOfB;
    private String tokenA;

    @BeforeEach
    void fixtures() {
        partnerA = insertPartner();
        partnerB = insertPartner();
        branch = insertBranch();
        UUID contractA = insertContract(partnerA, branch, "USD", "APPROVED", null);
        UUID contractB = insertContract(partnerB, branch, "USD", "APPROVED", null);
        orderOfA = insertOrder(contractA, partnerA, branch, "USD", "APPROVED", null);
        orderOfB = insertOrder(contractB, partnerB, branch, "USD", "APPROVED", null);
        tokenA = partnerToken(partnerA);
    }

    @Test
    void partnerOpeningAnotherPartnersOrderGetsNotFoundWithoutLeakingExistence() throws Exception {
        MvcResult foreign = mvc.perform(get(API + "/orders/" + orderOfB)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andReturn();
        MvcResult missing = mvc.perform(get(API + "/orders/" + UUID.randomUUID())
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNotFound())
                .andReturn();

        JsonNode foreignBody = JSON.readTree(foreign.getResponse().getContentAsString());
        JsonNode missingBody = JSON.readTree(missing.getResponse().getContentAsString());
        assertThat(foreignBody.path("detail").asString()).isEqualTo(missingBody.path("detail").asString());
        assertThat(foreignBody.path("code").asString()).isEqualTo(missingBody.path("code").asString());
        // "instance" lặp lại đường dẫn người gọi đã gửi, nên chỉ kiểm nội dung lỗi và mã lỗi; không được nhắc tới đối tác B.
        assertThat(foreign.getResponse().getContentAsString()).doesNotContain(partnerB.toString());
    }

    @Test
    void partnerCanReadItsOwnOrder() throws Exception {
        mvc.perform(get(API + "/orders/" + orderOfA).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk());
    }

    @Test
    void partnerOrderListContainsOnlyItsOwnOrders() throws Exception {
        String body = mvc.perform(get(API + "/orders").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains(orderOfA.toString()).doesNotContain(orderOfB.toString());
    }

    @Test
    void partnerTokenCannotCallInternalWriteApis() throws Exception {
        UUID contractOfA = insertContract(partnerA, branch, "USD", "APPROVED", null);
        String contractBody = json("partnerId", partnerA.toString(), "branchId", branch.toString(),
                "direction", "IMPORT", "incoterm", "FOB", "currency", "USD", "totalValue", "1000",
                "signedDate", today().toString(), "validFrom", today().minusDays(1).toString(),
                "validTo", today().plusYears(1).toString());

        mvc.perform(post(API + "/contracts")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType("application/json")
                        .content(contractBody))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

        mvc.perform(post(API + "/orders")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType("application/json")
                        .content(json("contractId", contractOfA.toString(), "orderDate", today().toString(),
                                "lines", java.util.List.of(Map.of("productId", UUID.randomUUID().toString(),
                                        "quantity", "1", "unitPrice", "1.00")))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

        mvc.perform(patch(API + "/orders/" + orderOfA)
                        .header("Authorization", "Bearer " + tokenA)
                        .header("If-Match", etag(versionOf("trade_order", orderOfA)))
                        .contentType("application/json")
                        .content(orderBody(contractOfA, insertProduct())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

        mvc.perform(post(API + "/orders/" + orderOfA + "/approve")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .header("If-Match", etag(versionOf("trade_order", orderOfA))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    /** Token đối tác với đúng quyền của role DOI_TAC trong ma trận, phạm vi là đối tác của người gọi. */
    private String partnerToken(UUID partner) {
        String sub = "sub-" + suffix();
        AccessContext ctx = new AccessContext(UUID.randomUUID(), sub, Realm.PARTNER,
                MATRIX.permissionsOf("DOI_TAC"), Set.of(), Set.of(partner), Set.of(), Map.of());
        CONTEXTS.put(sub, ctx);
        return TOKENS.issue(TestTokens.PARTNER_ISSUER, sub);
    }
}
