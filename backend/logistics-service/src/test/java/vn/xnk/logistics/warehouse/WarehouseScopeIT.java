package vn.xnk.logistics.warehouse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.common.security.AccessContext;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * FR-004, FR-017, permissions.md mục 5: thủ kho chi nhánh Hà Nội không thấy hay mở được kho của chi nhánh khác.
 * Truy cập theo id ngoài phạm vi trả 404 (không lộ sự tồn tại của kho).
 */
class WarehouseScopeIT extends LogisticsIntegrationTest {

    private static final Set<String> KEEPER_HN = PermissionMatrix.load().permissionsOf("THU_KHO");

    @Test
    void keeperOfHanoiGetsNotFoundForHoChiMinhWarehouseById() throws Exception {
        UUID hanoi = insertBranch();
        UUID hcm = insertBranch();
        UUID hcmWarehouse = insertWarehouse(hcm);
        UUID product = UUID.randomUUID();
        insertStockBalance(hcmWarehouse, product, hcm, "7");
        String token = register(internal(sub(), KEEPER_HN, hanoi));

        mvc.perform(get(API + "/stock-balances").param("warehouseId", hcmWarehouse.toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void keeperOfHanoiCannotMoveStockIntoHoChiMinhWarehouse() throws Exception {
        UUID hanoi = insertBranch();
        UUID hcm = insertBranch();
        UUID hcmWarehouse = insertWarehouse(hcm);
        String token = register(internal(sub(), KEEPER_HN, hanoi));

        mvc.perform(post(API + "/stock-movements")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"warehouseId\":\"" + hcmWarehouse + "\",\"productId\":\""
                                + UUID.randomUUID() + "\",\"type\":\"ADJUST\",\"quantity\":\"5\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        assertThat(countMovements(hcmWarehouse)).isZero();
    }

    @Test
    void keeperOfHanoiCannotOpenWarehouseInHoChiMinhBranch() throws Exception {
        UUID hanoi = insertBranch();
        UUID hcm = insertBranch();
        String token = register(internal(sub(), Set.of("shipment:manage"), hanoi));

        mvc.perform(post(API + "/warehouses")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"branchId\":\"" + hcm + "\",\"code\":\"HCM-01\",\"name\":\"Kho HCM\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void warehouseListShowsOnlyTheKeepersBranch() throws Exception {
        UUID hanoi = insertBranch();
        UUID hcm = insertBranch();
        UUID hanoiWarehouse = insertWarehouse(hanoi);
        UUID hcmWarehouse = insertWarehouse(hcm);
        String token = register(internal(sub(), KEEPER_HN, hanoi));

        mvc.perform(get(API + "/warehouses").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id", hasItem(hanoiWarehouse.toString())))
                .andExpect(jsonPath("$.items[*].id", not(hasItem(hcmWarehouse.toString()))));
    }

    @Test
    void keeperOfHanoiSeesNoBalancesOfHoChiMinhWithoutFilter() throws Exception {
        UUID hanoi = insertBranch();
        UUID hcm = insertBranch();
        UUID hcmWarehouse = insertWarehouse(hcm);
        UUID product = UUID.randomUUID();
        insertStockBalance(hcmWarehouse, product, hcm, "7");
        AccessContext keeper = internal(sub(), KEEPER_HN, hanoi);

        mvc.perform(get(API + "/stock-balances").header("Authorization", "Bearer " + register(keeper)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].warehouseId", not(hasItem(hcmWarehouse.toString()))));
    }
}
