package vn.xnk.logistics.shipment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * Sửa ETA sau khi lô đã đi (IN_TRANSIT, ARRIVED): chỉ đổi ETA, mỗi lần đổi ghi một bản lịch sử chỉ thêm.
 * Đổi các trường khác khi đã đi bị từ chối; lô đã kết thúc không đổi ETA.
 */
class ShipmentEtaUpdateIT extends LogisticsIntegrationTest {

    private static final Set<String> PLANNER = Set.of("shipment:read", "shipment:manage");

    @Test
    void etaCanChangeAfterDepartureAndIsRecorded() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID order = insertRefOrder(partner, branch, "USD");
        UUID shipment = insertShipment(order, partner, branch, "IN_TRANSIT");
        String token = register(internal(sub(), PLANNER, branch));

        mvc.perform(update(token, shipment, "\"0\"", order, null, "2026-12-25T00:00:00+07:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eta").value("2026-12-24T17:00:00Z"));

        Integer rows = jdbc.queryForObject(
                "SELECT count(*) FROM shipment_eta_history WHERE shipment_id = ? AND new_eta IS NOT NULL",
                Integer.class, shipment);
        assertThat(rows).isEqualTo(1);
    }

    @Test
    void otherFieldsCannotChangeAfterDeparture() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID order = insertRefOrder(partner, branch, "USD");
        UUID shipment = insertShipment(order, partner, branch, "IN_TRANSIT");
        String token = register(internal(sub(), PLANNER, branch));

        mvc.perform(update(token, shipment, "\"0\"", order, "EVERGREEN", null))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_STATE_TRANSITION"));
    }

    @Test
    void etaIsFrozenOnceDelivered() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID order = insertRefOrder(partner, branch, "USD");
        UUID shipment = insertShipment(order, partner, branch, "DELIVERED");
        String token = register(internal(sub(), PLANNER, branch));

        mvc.perform(update(token, shipment, "\"0\"", order, null, "2026-12-25T00:00:00+07:00"))
                .andExpect(status().isConflict());
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder update(
            String token, UUID id, String ifMatch, UUID orderId, String carrier, String eta) {
        String etaJson = eta == null ? "null" : "\"" + eta + "\"";
        String carrierJson = carrier == null ? "null" : "\"" + carrier + "\"";
        return patch(API + "/shipments/{id}", id)
                .header("Authorization", "Bearer " + token)
                .header("If-Match", ifMatch)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderId\":\"" + orderId + "\",\"mode\":\"SEA\",\"carrier\":" + carrierJson
                        + ",\"eta\":" + etaJson + "}");
    }
}
