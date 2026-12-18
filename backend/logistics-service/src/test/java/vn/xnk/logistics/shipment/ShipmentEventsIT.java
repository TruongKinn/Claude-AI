package vn.xnk.logistics.shipment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.networknt.schema.Error;
import com.networknt.schema.Schema;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import java.io.InputStream;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.security.AccessContext;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * FR-016, contracts/events.md: mỗi lần lô hàng đổi trạng thái ghi {@code shipment.status_changed} trong cùng
 * transaction (outbox), payload khớp JSON Schema của sự kiện. Chuyển sai không ghi sự kiện nào.
 */
class ShipmentEventsIT extends LogisticsIntegrationTest {

    private static final Set<String> PLANNER = Set.of("shipment:read", "shipment:manage");
    private static final String EVENT = "shipment.status_changed";
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void statusChangePublishesAnEventThatMatchesTheSchema() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID order = insertRefOrder(partner, branch, "USD");
        String token = register(internal(sub(), PLANNER, branch));

        MvcResult created = mvc.perform(post(API + "/shipments")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"orderId\":\"" + order + "\",\"mode\":\"SEA\",\"carrier\":\"MSC\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        String id = JSON.readTree(created.getResponse().getContentAsString()).path("id").asString();
        assertThat(countOutbox(EVENT, UUID.fromString(id))).isZero();

        mvc.perform(changeStatus(token, id, created.getResponse().getHeader("ETag"), "BOOKED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("BOOKED"));

        List<String> payloads = jdbc.queryForList(
                "SELECT payload::text FROM outbox_event WHERE event_type = ? AND key = ?", String.class, EVENT, id);
        assertThat(payloads).hasSize(1);
        JsonNode envelope = JSON.readTree(payloads.get(0));
        assertThat(validate(envelope)).isEmpty();

        assertThat(envelope.path("aggregateType").asString()).isEqualTo("Shipment");
        assertThat(envelope.path("aggregateId").asString()).isEqualTo(id);
        JsonNode p = envelope.path("payload");
        assertThat(p.path("shipmentId").asString()).isEqualTo(id);
        assertThat(p.path("no").asString()).startsWith("LH-");
        assertThat(p.path("orderId").asString()).isEqualTo(order.toString());
        assertThat(p.path("partnerId").asString()).isEqualTo(partner.toString());
        assertThat(p.path("branchId").asString()).isEqualTo(branch.toString());
        assertThat(p.path("fromStatus").asString()).isEqualTo("PLANNED");
        assertThat(p.path("toStatus").asString()).isEqualTo("BOOKED");
    }

    @Test
    void rejectedTransitionPublishesNothing() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID shipment = insertShipment(insertRefOrder(partner, branch, "USD"), partner, branch, "PLANNED");
        String token = register(internal(sub(), PLANNER, branch));

        mvc.perform(changeStatus(token, shipment.toString(), "\"0\"", "ARRIVED"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_STATE_TRANSITION"));
        assertThat(countOutbox(EVENT, shipment)).isZero();
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder changeStatus(
            String token, String id, String ifMatch, String toStatus) {
        return post(API + "/shipments/{id}/status", id)
                .header("Authorization", "Bearer " + token)
                .header("If-Match", ifMatch)
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"toStatus\":\"" + toStatus + "\"}");
    }

    private static List<Error> validate(JsonNode envelope) throws Exception {
        SchemaRegistry registry = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);
        Schema schema;
        try (InputStream in = ShipmentEventsIT.class.getResourceAsStream("/events/" + EVENT + ".v1.json")) {
            schema = registry.getSchema(JSON.readTree(in));
        }
        return schema.validate(envelope);
    }
}
