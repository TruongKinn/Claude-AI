package vn.xnk.platform.workflow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/** Quy trình VN ↔ Hàn từ định nghĩa mẫu, chạy qua consumer, API và job cảnh báo thật. */
@TestPropertySource(properties = {
        "xnk.workflow.enabled=true",
        "xnk.workflow.alert-interval=PT24H",
        "spring.kafka.listener.auto-startup=false"})
class WorkflowIT extends AbstractPlatformIT {

    private static final String API = "/api/platform/v1/workflows";
    private static final Set<String> ALL = Set.of("workflow:read", "order:approve", "order:update",
            "document:create", "document:approve", "document:submit", "shipment:manage", "stock:move",
            "payment:record");

    private static final UUID HCM = UUID.fromString("00000000-0000-7000-8000-000000000001");
    private static final UUID BUSAN = UUID.fromString("00000000-0000-7000-8000-000000000002");

    @MockitoBean
    private MasterRefClient master;

    @Autowired
    private WorkflowConsumer consumer;

    @Autowired
    private SlaAlertJob alerts;

    private String admin;

    @BeforeEach
    void setUp() throws Exception {
        when(master.branches()).thenReturn(List.of(
                new MasterRefClient.BranchRef(HCM, "HCM", "VN", "Asia/Ho_Chi_Minh"),
                new MasterRefClient.BranchRef(BUSAN, "BUSAN", "KR", "Asia/Seoul")));
        admin = user(Set.of("workflow:publish"), HCM);
    }

    // ---- định nghĩa ----

    @Test
    void publishAssignsIncreasingVersionsAndFreezesThePublishedOne() throws Exception {
        String first = createDefinition(sample());
        int v1 = JSON.readTree(publishDefinition(first).getResponse().getContentAsString()).get("version").asInt();
        int v2 = JSON.readTree(publishDefinition(createDefinition(sample())).getResponse().getContentAsString())
                .get("version").asInt();

        assertThat(v2).isEqualTo(v1 + 1);
        assertStatus(publishDefinition(first), 409);
    }

    @Test
    void invalidDefinitionNamesTheNode() throws Exception {
        MvcResult result = send(post(API + "/definitions"), admin,
                sample().replace("\"after\": [\"documents\"]", "\"after\": [\"nope\"]"));

        assertStatus(result, 422);
        assertThat(result.getResponse().getContentAsString()).contains("nodes.kr_review", "UNKNOWN_AFTER");
    }

    @Test
    void publishIsBlockedWhenTheForeignBranchDoesNotExist() throws Exception {
        String id = createDefinition(sample().replace("\"KR\": \"BUSAN\"", "\"KR\": \"SEOUL\""));

        MvcResult result = publishDefinition(id);

        assertStatus(result, 422);
        assertThat(result.getResponse().getContentAsString()).contains("UNKNOWN_BRANCH");
    }

    // ---- chạy quy trình ----

    @Test
    void onlyExportOrdersToAKoreanPartnerStartTheFlow() throws Exception {
        publishSample();

        assertThat(instanceCount(order("EXPORT", "US"))).isZero();
        assertThat(instanceCount(order("IMPORT", "KR"))).isZero();
        assertThat(instanceCount(order("EXPORT", "KR"))).isEqualTo(1);
    }

    @Test
    void fullFlowFromApprovalToClose() throws Exception {
        publishSample();
        UUID orderId = order("EXPORT", "KR");
        String vn = user(ALL, HCM);
        String kr = user(ALL, BUSAN);

        event("order.approved", Map.of("orderId", orderId.toString()));
        String id = instanceId(orderId);
        assertThat(statusOf(id, vn, "kr_confirm")).isEqualTo("READY");

        assertStatus(act(id, "kr_confirm", "complete", vn, null), 403);
        assertStatus(act(id, "kr_confirm", "complete", kr, null), 200);
        assertStatus(act(id, "booking", "complete", vn, null), 409);

        UUID replayed = Ids.newUuidV7();
        shipment(replayed, orderId, "BOOKED");
        shipment(replayed, orderId, "BOOKED");
        shipment(Ids.newUuidV7(), orderId, "BOOKED");
        assertThat(statusOf(id, vn, "booking")).isEqualTo("DONE");
        assertThat(count("SELECT count(*) FROM platform.workflow_history WHERE instance_id = ?::uuid "
                + "AND node_id = 'booking' AND status = 'DONE'", id)).isEqualTo(1);

        assertStatus(act(id, "documents", "complete", vn, null), 200);
        assertStatus(act(id, "kr_review", "reject", kr, null), 422);
        assertStatus(act(id, "kr_review", "reject", kr, "Sai mã HS"), 200);
        assertThat(statusOf(id, vn, "documents")).isEqualTo("READY");
        assertStatus(act(id, "documents", "complete", vn, null), 200);
        assertStatus(act(id, "kr_review", "complete", kr, null), 200);

        // Sự kiện đến trước khi bước mở: ghi nhớ rồi tự hoàn thành.
        shipment(Ids.newUuidV7(), orderId, "IN_TRANSIT");
        assertThat(statusOf(id, vn, "departed")).isEqualTo("WAITING");
        assertStatus(act(id, "vn_customs", "complete", vn, null), 200);
        assertThat(statusOf(id, vn, "departed")).isEqualTo("DONE");
        shipment(Ids.newUuidV7(), orderId, "ARRIVED");

        assertStatus(act(id, "kr_customs", "complete", kr, null), 200);
        assertStatus(act(id, "kr_received", "complete", kr, null), 200);
        assertStatus(act(id, "payment", "complete", vn, null), 200);
        MvcResult last = act(id, "close", "complete", vn, null);

        assertThat(JSON.readTree(last.getResponse().getContentAsString()).get("status").asString())
                .isEqualTo("COMPLETED");
    }

    @Test
    void twoBranchesCompletingTogetherOpenTheJoinOnce() throws Exception {
        publishSample();
        UUID orderId = order("EXPORT", "KR");
        String vn = user(ALL, HCM);
        String kr = user(ALL, BUSAN);
        event("order.approved", Map.of("orderId", orderId.toString()));
        String id = instanceId(orderId);
        act(id, "kr_confirm", "complete", kr, null);
        act(id, "documents", "complete", vn, null);

        CompletableFuture<Void> booking = CompletableFuture.runAsync(
                () -> run(() -> shipment(Ids.newUuidV7(), orderId, "BOOKED")));
        CompletableFuture<Void> review = CompletableFuture.runAsync(
                () -> run(() -> act(id, "kr_review", "complete", kr, null)));
        CompletableFuture.allOf(booking, review).join();

        assertThat(statusOf(id, vn, "vn_customs")).isEqualTo("READY");
        assertThat(count("SELECT count(*) FROM platform.workflow_history WHERE instance_id = ?::uuid "
                + "AND node_id = 'vn_customs' AND status = 'READY'", id)).isEqualTo(1);
    }

    @Test
    void cancelledOrderCancelsTheFlow() throws Exception {
        publishSample();
        UUID orderId = order("EXPORT", "KR");

        event("order.cancelled", Map.of("orderId", orderId.toString(), "reason", "Khách hủy"));

        assertThat(count("SELECT count(*) FROM platform.workflow_instance WHERE order_id = ? "
                + "AND status = 'CANCELLED'", orderId)).isEqualTo(1);
    }

    @Test
    void outsiderDoesNotSeeTheInstance() throws Exception {
        publishSample();
        UUID orderId = order("EXPORT", "KR");
        String outsider = user(ALL, Ids.newUuidV7());

        assertStatus(send(get(API + "/instances/" + instanceId(orderId)), outsider, null), 404);
        assertThat(send(get(API + "/instances").param("orderId", orderId.toString()), outsider, null)
                .getResponse().getContentAsString()).isEqualTo("[]");
    }

    @Test
    void eventsArrivingBeforeTheOrderAreAppliedWhenTheFlowStarts() throws Exception {
        publishSample();
        UUID orderId = Ids.newUuidV7();

        event("order.approved", Map.of("orderId", orderId.toString()));
        order(orderId, "EXPORT", "KR");

        assertThat(statusOf(instanceId(orderId), user(ALL, HCM), "order_ok")).isEqualTo("DONE");
    }

    @Test
    void ordersCreatedBeforeTheFirstPublicationNeverStartAFlow() throws Exception {
        publishSample();
        UUID orderId = Ids.newUuidV7();
        UUID partner = Ids.newUuidV7();
        when(master.partnerCountry(partner)).thenReturn("KR");

        consumer.onBusinessEvent(JSON.writeValueAsString(new EventEnvelope(Ids.newUuidV7(), "order.created", 1,
                Instant.parse("2020-01-01T00:00:00Z"), "Order", Ids.newUuidV7(), "trace-it", null,
                JSON.valueToTree(Map.of("orderId", orderId.toString(), "no", "DH-cu", "partnerId",
                        partner.toString(), "branchId", HCM.toString(), "direction", "EXPORT")))));

        assertThat(instanceCount(orderId)).isZero();
    }

    @Test
    void theForeignBranchIsToldWhenItIsTheirTurn() throws Exception {
        publishSample();
        UUID busanUser = Ids.newUuidV7();
        insertRecipient(busanUser, "sub-" + busanUser, Realm.INTERNAL, null, Set.of(BUSAN), Set.of("order:update"),
                null, "vi");
        UUID orderId = order("EXPORT", "KR");

        event("order.approved", Map.of("orderId", orderId.toString()));

        assertThat(count("SELECT count(*) FROM platform.notification WHERE user_id = ? "
                + "AND type = 'workflow.task_ready' AND link = ?", busanUser,
                "/orders/" + orderId + "/workflow")).isEqualTo(1);
    }

    // ---- cảnh báo SLA ----

    @Test
    void overdueNodeNotifiesAssigneeAndApproverOnce() throws Exception {
        publishSample();
        UUID orderId = order("EXPORT", "KR");
        String id = instanceId(orderId);
        UUID assignee = Ids.newUuidV7();
        insertRecipient(assignee, "sub-" + assignee, Realm.INTERNAL, null, Set.of(HCM), Set.of("order:approve"),
                null, "vi");
        jdbc.update("UPDATE platform.workflow_node SET due_at = ? WHERE instance_id = ?::uuid "
                + "AND node_id = 'order_ok'", Timestamp.from(Instant.now().minusSeconds(60)), id);

        alerts.run();
        jdbc.update("DELETE FROM platform.shedlock WHERE name = 'platform.workflow.sla-alert'");
        alerts.run();

        assertThat(count("SELECT count(*) FROM platform.notification WHERE user_id = ? "
                + "AND type = 'workflow.sla_overdue'", assignee)).isEqualTo(1);
    }

    // ---- trợ giúp ----

    private interface Action {
        void run() throws Exception;
    }

    private static void run(Action action) {
        try {
            action.run();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private String sample() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/workflow/export-vn-kr.json")) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private String user(Set<String> permissions, UUID branch) {
        String sub = "sub-wf-" + Ids.newUuidV7();
        grant(sub, internalUser(Ids.newUuidV7(), sub, permissions, Set.of(branch)));
        return sub;
    }

    private MvcResult send(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request,
            String sub, String body) throws Exception {
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        request.header("Idempotency-Key", UUID.randomUUID().toString());
        return call(request, bearer(sub));
    }

    private String createDefinition(String body) throws Exception {
        MvcResult result = send(post(API + "/definitions"), admin, body);
        assertStatus(result, 201);
        return JSON.readTree(result.getResponse().getContentAsString()).get("id").asString();
    }

    private MvcResult publishDefinition(String id) throws Exception {
        return send(post(API + "/definitions/" + id + "/publish"), admin, null);
    }

    private void publishSample() throws Exception {
        assertStatus(publishDefinition(createDefinition(sample())), 200);
    }

    private UUID order(String direction, String country) throws Exception {
        return order(Ids.newUuidV7(), direction, country);
    }

    private UUID order(UUID orderId, String direction, String country) throws Exception {
        UUID partner = Ids.newUuidV7();
        when(master.partnerCountry(partner)).thenReturn(country);
        Map<String, Object> payload = new HashMap<>();
        payload.put("orderId", orderId.toString());
        payload.put("no", "DH-" + orderId);
        payload.put("partnerId", partner.toString());
        payload.put("branchId", HCM.toString());
        payload.put("direction", direction);
        event("order.created", payload);
        return orderId;
    }

    private void shipment(UUID eventId, UUID orderId, String toStatus) throws Exception {
        consumer.onBusinessEvent(JSON.writeValueAsString(envelope(eventId, "shipment.status_changed", "Shipment",
                Ids.newUuidV7(), null, Map.of("orderId", orderId.toString(), "toStatus", toStatus))));
    }

    private void event(String type, Map<String, ?> payload) throws Exception {
        consumer.onBusinessEvent(JSON.writeValueAsString(envelope(Ids.newUuidV7(), type, "Order",
                Ids.newUuidV7(), null, new HashMap<>(payload))));
    }

    private long instanceCount(UUID orderId) {
        return count("SELECT count(*) FROM platform.workflow_instance WHERE order_id = ?", orderId);
    }

    private String instanceId(UUID orderId) {
        return jdbc.queryForObject("SELECT id::text FROM platform.workflow_instance WHERE order_id = ?",
                String.class, orderId);
    }

    private String statusOf(String instanceId, String sub, String nodeId) throws Exception {
        JsonNode body = JSON.readTree(send(get(API + "/instances/" + instanceId), sub, null)
                .getResponse().getContentAsString());
        for (JsonNode node : body.get("nodes")) {
            if (node.get("id").asString().equals(nodeId)) {
                return node.get("status").asString();
            }
        }
        throw new AssertionError("Không có bước " + nodeId);
    }

    private MvcResult act(String instanceId, String nodeId, String action, String sub, String reason)
            throws Exception {
        return send(post(API + "/instances/" + instanceId + "/nodes/" + nodeId + "/" + action), sub,
                reason == null ? "{}" : "{\"reason\":\"" + reason + "\"}");
    }
}
