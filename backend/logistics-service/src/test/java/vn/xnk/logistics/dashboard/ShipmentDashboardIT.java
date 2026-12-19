package vn.xnk.logistics.dashboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/** Lô hàng đang đi theo trạng thái: chỉ tính trạng thái chưa kết thúc, đúng phạm vi và đúng quyền. */
class ShipmentDashboardIT extends LogisticsIntegrationTest {

    private static final String URL = API + "/dashboards/shipments-in-flight";
    private static final PermissionMatrix MATRIX = PermissionMatrix.load();
    private static final ObjectMapper JSON = new ObjectMapper();

    private UUID branchA;
    private UUID branchB;
    private UUID partnerA;
    private UUID partnerB;

    @BeforeEach
    void fixtures() {
        branchA = UUID.randomUUID();
        branchB = UUID.randomUUID();
        partnerA = UUID.randomUUID();
        partnerB = UUID.randomUUID();
        UUID orderA = insertRefOrder(partnerA, branchA, "USD");
        UUID orderB = insertRefOrder(partnerB, branchB, "USD");
        insertShipment(orderA, partnerA, branchA, "IN_TRANSIT");
        insertShipment(orderA, partnerA, branchA, "IN_TRANSIT");
        insertShipment(orderA, partnerA, branchA, "BOOKED");
        insertShipment(orderA, partnerA, branchA, "DELIVERED");
        insertShipment(orderA, partnerA, branchA, "CANCELLED");
        insertShipment(orderB, partnerB, branchB, "ARRIVED");
    }

    @Test
    void countsOnlyInFlightStatusesInTheCallersBranch() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("LOGISTICS"), branchA));

        JsonNode body = call(token);

        assertThat(body.path("total").asLong()).isEqualTo(3);
        assertThat(countOf(body, "IN_TRANSIT")).isEqualTo(2);
        assertThat(countOf(body, "BOOKED")).isEqualTo(1);
        assertThat(countOf(body, "ARRIVED")).isZero();
        assertThat(body.path("items")).hasSize(5);
        assertThat(body.toString()).doesNotContain("DELIVERED").doesNotContain("CANCELLED");
    }

    @Test
    void partnerSeesOnlyItsOwnShipments() throws Exception {
        String token = register(partner(sub(), Set.of("shipment:read"), partnerB));

        JsonNode body = call(token);

        assertThat(body.path("total").asLong()).isEqualTo(1);
        assertThat(countOf(body, "ARRIVED")).isEqualTo(1);
    }

    @Test
    void roleWithoutShipmentReadIsForbidden() throws Exception {
        String token = register(internal(sub(), MATRIX.permissionsOf("KE_TOAN").stream()
                .filter(p -> !p.equals("shipment:read")).collect(java.util.stream.Collectors.toSet()), branchA));

        mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    private JsonNode call(String token) throws Exception {
        String json = mvc.perform(get(URL).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JSON.readTree(json);
    }

    private static long countOf(JsonNode body, String status) {
        for (JsonNode item : body.path("items")) {
            if (status.equals(item.path("status").asString())) {
                return item.path("count").asLong();
            }
        }
        throw new AssertionError("Thiếu trạng thái " + status);
    }
}
