package vn.xnk.logistics;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/** US1 tình huống 3, permissions.md mục 4: branchId chỉ thu hẹp trong phạm vi, không bao giờ mở rộng. */
class BranchFilterIT extends LogisticsIntegrationTest {

    private static final Set<String> READER = Set.of("shipment:read", "document:read", "stock:read");

    private UUID hanoi;
    private UUID hcm;
    private UUID outside;
    private String token;

    @BeforeEach
    void twoBranchesInScope() {
        hanoi = insertBranch();
        hcm = insertBranch();
        outside = insertBranch();
        token = register(new AccessContext(UUID.randomUUID(), sub(), Realm.INTERNAL, READER, Set.of(hanoi, hcm),
                Set.of(), Set.of(), Map.of()));
    }

    @Test
    void shipmentsAndDocuments() throws Exception {
        String[] shipments = new String[3];
        String[] documents = new String[3];
        UUID[] branches = {hanoi, hcm, outside};
        for (int i = 0; i < branches.length; i++) {
            UUID partner = UUID.randomUUID();
            UUID order = insertRefOrder(partner, branches[i], "USD");
            shipments[i] = insertShipment(order, partner, branches[i], "PLANNED").toString();
            documents[i] = insertDocument(order, partner, branches[i], "DRAFT", UUID.randomUUID(), null).toString();
        }

        list("/shipments", null).andExpect(jsonPath("$.items[*].id", containsInAnyOrder(shipments[0], shipments[1])));
        list("/shipments", hcm).andExpect(jsonPath("$.items[*].id", contains(shipments[1])));
        list("/shipments", outside).andExpect(jsonPath("$.items", empty()));
        list("/documents", null).andExpect(jsonPath("$.items[*].id", containsInAnyOrder(documents[0], documents[1])));
        list("/documents", hcm).andExpect(jsonPath("$.items[*].id", contains(documents[1])));
        list("/documents", outside).andExpect(jsonPath("$.items", empty()));
    }

    @Test
    void stockBalancesAndMovements() throws Exception {
        String[] warehouses = new String[3];
        UUID[] branches = {hanoi, hcm, outside};
        for (int i = 0; i < branches.length; i++) {
            UUID warehouse = insertWarehouse(branches[i]);
            UUID product = UUID.randomUUID();
            insertStockBalance(warehouse, product, branches[i], "7");
            jdbc.update("INSERT INTO stock_movement (id, warehouse_id, branch_id, product_id, type, quantity, "
                    + "occurred_at, created_by) VALUES (?, ?, ?, ?, 'ADJUST', 7, now(), ?)", UUID.randomUUID(), warehouse, branches[i], product,
                    UUID.randomUUID());
            warehouses[i] = warehouse.toString();
        }

        for (String path : new String[] {"/stock-balances", "/stock-movements"}) {
            list(path, null).andExpect(
                    jsonPath("$.items[*].warehouseId", containsInAnyOrder(warehouses[0], warehouses[1])));
            list(path, hcm).andExpect(jsonPath("$.items[*].warehouseId", contains(warehouses[1])));
            list(path, outside).andExpect(jsonPath("$.items", empty()));
        }
    }

    private ResultActions list(String path, UUID branchId) throws Exception {
        var request = get(API + path).header("Authorization", "Bearer " + token);
        if (branchId != null) {
            request.param("branchId", branchId.toString());
        }
        return mvc.perform(request).andExpect(status().isOk());
    }
}
