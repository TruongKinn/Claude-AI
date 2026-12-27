package vn.xnk.trade.aiapproval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import vn.xnk.trade.aiapproval.AiAutoApprovalService.Result;
import vn.xnk.trade.support.EventSchemas;
import vn.xnk.trade.support.TradeIntegrationTest;

/**
 * AI tự duyệt đơn: duyệt khi đủ điều kiện, chặn từng điều kiện, không bao giờ duyệt đơn do AI soạn hay nộp, phân quyền
 * của màn hình quản lý, hủy duyệt, và nhật ký chỉ thêm. Job quét bị đẩy lùi để không chen vào test.
 */
@TestPropertySource(properties = {
        "xnk.ai-approval.enabled=true",
        "xnk.ai-approval.sweep-initial-delay-ms=3600000"})
class AiAutoApprovalIT extends TradeIntegrationTest {

    @Autowired
    private AiAutoApprovalService service;

    @Autowired
    private AiApprovalSettings settings;

    /** Chi nhánh, đối tác, sản phẩm, hợp đồng đã duyệt, một đơn cũ do người duyệt, và người dùng. */
    private record World(UUID branch, UUID partner, UUID product, UUID contract, String clerk, String director) {
    }

    private World world() throws Exception {
        UUID branch = insertBranch();
        UUID partner = insertPartner();
        UUID product = insertProduct();
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        UUID oldOrder = insertOrder(contract, partner, branch, "USD", "APPROVED", UUID.randomUUID());
        jdbc.update("UPDATE trade_order SET approved_by = ?, approval_mode = 'HUMAN' WHERE id = ?",
                UUID.randomUUID(), oldOrder);
        String clerk = register(internalContext("NV_KINH_DOANH", Set.of(branch), Set.of("USD"), Map.of()));
        String director = register(internalContext("GIAM_DOC_XNK", Set.of(branch), Set.of("USD"), Map.of()));
        return new World(branch, partner, product, contract, clerk, director);
    }

    private void enable(World w, String max, int cap) throws Exception {
        MvcResult r = mvc.perform(put(API + "/ai-approval/branches/" + w.branch() + "/config")
                .header("Authorization", "Bearer " + w.director())
                .contentType(MediaType.APPLICATION_JSON)
                .content(max == null ? json("enabled", true, "dailyCap", cap)
                        : json("enabled", true, "maxOrderAmount", max, "dailyCap", cap))).andReturn();
        assertThat(r.getResponse().getStatus()).as("bật AI").isEqualTo(200);
    }

    private void band(World w, String min, String max) throws Exception {
        MvcResult r = mvc.perform(put(API + "/ai-approval/price-bands")
                .header("Authorization", "Bearer " + w.director())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json("productId", w.product().toString(), "currency", "USD", "minPrice", min,
                        "maxPrice", max))).andReturn();
        assertThat(r.getResponse().getStatus()).as("khung giá").isEqualTo(200);
    }

    /** Người dùng lập đơn 2 x 10.00 = 20.00 USD rồi nộp. */
    private UUID submittedOrder(World w, String origin) throws Exception {
        String body = origin == null ? orderBody(w.contract(), w.product())
                : json("contractId", w.contract().toString(), "orderDate", today().toString(), "origin", origin,
                        "lines", List.of(Map.of("productId", w.product().toString(), "quantity", "2",
                                "unitPrice", "10.00")));
        MvcResult created = mvc.perform(post(API + "/orders")
                .header("Authorization", "Bearer " + w.clerk())
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
        assertThat(created.getResponse().getStatus()).isEqualTo(201);
        UUID id = UUID.fromString(JSON.readTree(created.getResponse().getContentAsString()).path("id").asString());
        MvcResult submitted = mvc.perform(post(API + "/orders/" + id + "/submit")
                .header("Authorization", "Bearer " + w.clerk())
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .header("If-Match", etag(versionOf("trade_order", id)))).andReturn();
        assertThat(submitted.getResponse().getStatus()).isEqualTo(200);
        return id;
    }

    private String statusOf(UUID order) {
        return jdbc.queryForObject("SELECT status FROM trade_order WHERE id = ?", String.class, order);
    }

    private long logs(UUID order, String outcome) {
        return count("SELECT count(*) FROM ai_approval_log WHERE order_id = ? AND outcome = ?", order, outcome);
    }

    private String failedChecks(UUID order) throws Exception {
        String checks = jdbc.queryForObject("""
                SELECT checks FROM ai_approval_log WHERE order_id = ? AND outcome = 'SKIPPED'
                ORDER BY id DESC LIMIT 1""", String.class, order);
        StringBuilder out = new StringBuilder();
        for (JsonNode c : JSON.readTree(checks)) {
            if (!c.path("ok").asBoolean()) {
                out.append(c.path("code").asString()).append(' ');
            }
        }
        return out.toString().trim();
    }

    @Test
    void approvesAnOrderWhenEveryConditionHolds() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);

        assertThat(service.process(order).result()).isEqualTo(Result.APPROVED);

        assertThat(statusOf(order)).isEqualTo("APPROVED");
        assertThat(jdbc.queryForObject("SELECT approval_mode FROM trade_order WHERE id = ?", String.class, order))
                .isEqualTo("AI");
        assertThat(jdbc.queryForObject("SELECT approved_by FROM trade_order WHERE id = ?", UUID.class, order))
                .isEqualTo(settings.approverId());
        assertThat(logs(order, "APPROVED")).isEqualTo(1);
        assertThat(count("SELECT count(*) FROM outbox_event WHERE event_type = 'order.auto_approved' AND key = ?",
                order.toString())).isEqualTo(1);
        assertThat(count("SELECT count(*) FROM outbox_event WHERE event_type = 'order.approved' AND key = ?",
                order.toString())).isEqualTo(1);
        // Chạy lại không duyệt lần hai.
        assertThat(service.process(order).result()).isEqualTo(Result.NOT_PENDING);
        assertThat(logs(order, "APPROVED")).isEqualTo(1);
    }

    @Test
    void theApprovedEventOfTheAiPathCarriesThePaymentTerms() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "5", "20");
        insertPaymentTerm(w.contract(), 0, "40.00", "ORDER_DATE", 0);
        insertPaymentTerm(w.contract(), 1, "60.00", "ARRIVAL_DATE", 30);
        UUID order = submittedOrder(w, null);

        assertThat(service.process(order).result()).isEqualTo(Result.APPROVED);

        String envelope = outboxEvent("order.approved", order);
        assertThat(EventSchemas.errors("order.approved", envelope)).isEmpty();
        JsonNode terms = JSON.readTree(envelope).path("payload").path("paymentTerms");
        assertThat(terms).hasSize(2);
        assertThat(terms.get(0).path("percent").asString()).isEqualTo("40.00");
        assertThat(terms.get(1).path("trigger").asString()).isEqualTo("ARRIVAL_DATE");
    }

    @Test
    void doesNothingWhenTheBranchSwitchIsOff() throws Exception {
        World w = world();
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);

        assertThat(service.process(order).result()).isEqualTo(Result.DISABLED);

        assertThat(statusOf(order)).isEqualTo("SUBMITTED");
        assertThat(count("SELECT count(*) FROM ai_approval_log WHERE order_id = ?", order)).isZero();
    }

    @Test
    void doesNotApproveWithoutAPriceBand() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        UUID order = submittedOrder(w, null);

        assertThat(service.process(order).result()).isEqualTo(Result.SKIPPED);

        assertThat(statusOf(order)).isEqualTo("SUBMITTED");
        assertThat(failedChecks(order)).isEqualTo("D_PRICE");
        // Chạy lại ngay không ghi thêm bản ghi bỏ qua cho cùng phiên bản đơn.
        service.process(order);
        assertThat(logs(order, "SKIPPED")).isEqualTo(1);
    }

    @Test
    void doesNotApproveWhenNoMaxOrderAmountIsSet() throws Exception {
        World w = world();
        enable(w, null, 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);

        assertThat(service.process(order).result()).isEqualTo(Result.SKIPPED);
        assertThat(failedChecks(order)).isEqualTo("H_LIMITS");
    }

    @Test
    void neverApprovesAnOrderDraftedByTheAssistant() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, "AI_DRAFT");

        assertThat(service.process(order).result()).isEqualTo(Result.SKIPPED);

        assertThat(statusOf(order)).isEqualTo("SUBMITTED");
        assertThat(failedChecks(order)).isEqualTo("I_AUTHORSHIP");
    }

    @Test
    void neverApprovesAnOrderSubmittedByTheAiIdentity() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);
        jdbc.update("UPDATE trade_order SET submitted_by = ? WHERE id = ?", settings.approverId(), order);

        assertThat(service.process(order).result()).isEqualTo(Result.SKIPPED);
        assertThat(statusOf(order)).isEqualTo("SUBMITTED");
        assertThat(failedChecks(order)).isEqualTo("I_AUTHORSHIP");
    }

    @Test
    void dailyCapIsEnforcedAcrossOrders() throws Exception {
        World w = world();
        enable(w, "1000", 1);
        band(w, "5", "20");
        UUID first = submittedOrder(w, null);
        UUID second = submittedOrder(w, null);

        assertThat(service.process(first).result()).isEqualTo(Result.APPROVED);
        assertThat(service.process(second).result()).isEqualTo(Result.SKIPPED);

        assertThat(statusOf(second)).isEqualTo("SUBMITTED");
        assertThat(failedChecks(second)).isEqualTo("J_DAILY_CAP");
    }

    @Test
    void doesNotApproveANewPartnerWithoutAHumanApprovedHistory() throws Exception {
        World w = world();
        jdbc.update("UPDATE trade_order SET approval_mode = NULL WHERE partner_id = ?", w.partner());
        enable(w, "1000", 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);

        assertThat(service.process(order).result()).isEqualTo(Result.SKIPPED);
        assertThat(failedChecks(order)).isEqualTo("L_PARTNER_HISTORY");
    }

    @Test
    void priceOutsideTheBandIsBlocked() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "11", "20");
        UUID order = submittedOrder(w, null);

        assertThat(service.process(order).result()).isEqualTo(Result.SKIPPED);
        assertThat(failedChecks(order)).isEqualTo("D_PRICE");
    }

    @Test
    void expiredContractIsBlocked() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);
        jdbc.update("UPDATE contract SET valid_to = ? WHERE id = ?", today().minusDays(1), w.contract());

        assertThat(service.process(order).result()).isEqualTo(Result.SKIPPED);
        assertThat(failedChecks(order)).isEqualTo("B_CONTRACT");
    }

    @Test
    void creditLimitOfTheContractIsEnforced() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);
        // Hợp đồng chỉ còn chỗ cho 10 USD, đơn này là 20 USD.
        jdbc.update("UPDATE contract SET total_value = '10.0000' WHERE id = ?", w.contract());

        assertThat(service.process(order).result()).isEqualTo(Result.SKIPPED);
        assertThat(failedChecks(order)).isEqualTo("C_CREDIT");
    }

    @Test
    void managementScreenIsRestrictedByPermissionAndBranchScope() throws Exception {
        World w = world();
        UUID otherBranch = insertBranch();

        assertThat(mvc.perform(get(API + "/ai-approval/overview")
                .header("Authorization", "Bearer " + w.clerk())).andReturn().getResponse().getStatus())
                .isEqualTo(403);
        assertThat(mvc.perform(put(API + "/ai-approval/branches/" + w.branch() + "/config")
                .header("Authorization", "Bearer " + w.clerk()).contentType(MediaType.APPLICATION_JSON)
                .content(json("enabled", true, "dailyCap", 5))).andReturn().getResponse().getStatus())
                .isEqualTo(403);
        assertThat(mvc.perform(put(API + "/ai-approval/branches/" + otherBranch + "/config")
                .header("Authorization", "Bearer " + w.director()).contentType(MediaType.APPLICATION_JSON)
                .content(json("enabled", true, "dailyCap", 5))).andReturn().getResponse().getStatus())
                .isEqualTo(404);

        MvcResult overview = mvc.perform(get(API + "/ai-approval/overview")
                .header("Authorization", "Bearer " + w.director())).andReturn();
        assertThat(overview.getResponse().getStatus()).isEqualTo(200);
        JsonNode body = JSON.readTree(overview.getResponse().getContentAsString());
        assertThat(body.path("globalEnabled").asBoolean()).isTrue();
        assertThat(body.path("branches")).hasSize(1);
        assertThat(body.path("branches").get(0).path("enabled").asBoolean()).isFalse();
    }

    @Test
    void decisionsAreListedAndRevokeCancelsOnlyAiApprovedOrders() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);
        service.process(order);

        MvcResult list = mvc.perform(get(API + "/ai-approval/decisions?outcome=APPROVED")
                .header("Authorization", "Bearer " + w.director())).andReturn();
        assertThat(list.getResponse().getStatus()).isEqualTo(200);
        JsonNode first = JSON.readTree(list.getResponse().getContentAsString()).path("items").get(0);
        assertThat(first.path("orderId").asString()).isEqualTo(order.toString());
        assertThat(first.path("checks").size()).isGreaterThan(5);

        // Đơn do người duyệt không hủy duyệt được qua đường này.
        UUID humanOrder = jdbc.queryForObject(
                "SELECT id FROM trade_order WHERE partner_id = ? AND approval_mode = 'HUMAN' LIMIT 1",
                UUID.class, w.partner());
        assertThat(revoke(w, humanOrder).getResponse().getStatus()).isEqualTo(409);
        // Người lập đơn không có quyền hủy duyệt.
        assertThat(mvc.perform(post(API + "/ai-approval/orders/" + order + "/revoke")
                .header("Authorization", "Bearer " + w.clerk())
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .header("If-Match", etag(versionOf("trade_order", order)))
                .contentType(MediaType.APPLICATION_JSON).content(json("reason", "x"))).andReturn()
                .getResponse().getStatus()).isEqualTo(403);

        assertThat(revoke(w, order).getResponse().getStatus()).isEqualTo(200);
        assertThat(statusOf(order)).isEqualTo("CANCELLED");
        assertThat(logs(order, "REVOKED")).isEqualTo(1);
        assertThat(logs(order, "APPROVED")).isEqualTo(1);
    }

    @Test
    void priceBandsCanBeListedAndDeleted() throws Exception {
        World w = world();
        band(w, "5", "20");
        MvcResult list = mvc.perform(get(API + "/ai-approval/price-bands?limit=200")
                .header("Authorization", "Bearer " + w.director())).andReturn();
        assertThat(list.getResponse().getContentAsString()).contains(w.product().toString());

        assertThat(mvc.perform(delete(API + "/ai-approval/price-bands/" + w.product() + "/USD")
                .header("Authorization", "Bearer " + w.director())).andReturn().getResponse().getStatus())
                .isEqualTo(204);
        assertThat(count("SELECT count(*) FROM product_price_band WHERE product_id = ?", w.product())).isZero();
        assertThat(mvc.perform(put(API + "/ai-approval/price-bands")
                .header("Authorization", "Bearer " + w.director()).contentType(MediaType.APPLICATION_JSON)
                .content(json("productId", w.product().toString(), "currency", "USD", "minPrice", "9",
                        "maxPrice", "3"))).andReturn().getResponse().getStatus()).isEqualTo(422);
    }

    @Test
    void theDecisionLogCannotBeEditedOrDeleted() throws Exception {
        World w = world();
        enable(w, "1000", 20);
        band(w, "5", "20");
        UUID order = submittedOrder(w, null);
        service.process(order);

        assertThatThrownBy(() -> jdbc.update("UPDATE ai_approval_log SET summary = 'sửa' WHERE order_id = ?", order))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM ai_approval_log WHERE order_id = ?", order))
                .isInstanceOf(DataAccessException.class);
    }

    private MvcResult revoke(World w, UUID order) throws Exception {
        return mvc.perform(post(API + "/ai-approval/orders/" + order + "/revoke")
                .header("Authorization", "Bearer " + w.director())
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .header("If-Match", etag(versionOf("trade_order", order)))
                .contentType(MediaType.APPLICATION_JSON).content(json("reason", "kiểm tra lại giá"))).andReturn();
    }
}
