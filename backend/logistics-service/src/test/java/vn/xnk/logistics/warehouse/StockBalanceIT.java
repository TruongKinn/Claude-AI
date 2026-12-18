package vn.xnk.logistics.warehouse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * FR-017, data-model.md mục 3: movement và balance cùng transaction; nhập chỉ cho lô hàng đã ARRIVED trở đi cùng
 * chi nhánh; xuất vượt tồn bị INSUFFICIENT_STOCK; đồng thời nhiều giao dịch không làm âm tồn.
 */
class StockBalanceIT extends LogisticsIntegrationTest {

    private static final Set<String> KEEPER = Set.of("stock:read", "stock:move", "warehouse:read");

    @Autowired
    private StockService stock;

    @Test
    void receivingFromArrivedShipmentIncreasesBalanceAndRecordsMovement() throws Exception {
        Fixture fx = new Fixture();
        String token = register(fx.keeper);

        mvc.perform(move(token, fx.warehouse, fx.product, fx.arrived, "IN", "10"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("IN"))
                .andExpect(jsonPath("$.quantity").value("10"));

        assertThat(balanceOf(fx.warehouse, fx.product)).isEqualByComparingTo("10");
        assertThat(countMovements(fx.warehouse)).isEqualTo(1);
    }

    @Test
    void issuingBeyondStockIsRejectedWithInsufficientStockAndLeavesNoTrace() throws Exception {
        Fixture fx = new Fixture();
        String token = register(fx.keeper);
        mvc.perform(move(token, fx.warehouse, fx.product, fx.arrived, "IN", "10")).andExpect(status().isCreated());

        mvc.perform(move(token, fx.warehouse, fx.product, null, "OUT", "15"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_STOCK"));

        assertThat(balanceOf(fx.warehouse, fx.product)).isEqualByComparingTo("10");
        assertThat(countMovements(fx.warehouse)).isEqualTo(1);
    }

    @Test
    void issuingWithinStockReducesBalance() throws Exception {
        Fixture fx = new Fixture();
        String token = register(fx.keeper);
        mvc.perform(move(token, fx.warehouse, fx.product, fx.arrived, "IN", "10")).andExpect(status().isCreated());

        mvc.perform(move(token, fx.warehouse, fx.product, null, "OUT", "4")).andExpect(status().isCreated());

        assertThat(balanceOf(fx.warehouse, fx.product)).isEqualByComparingTo("6");
    }

    @Test
    void receivingFromShipmentNotYetArrivedIsRejected() throws Exception {
        Fixture fx = new Fixture();
        String token = register(fx.keeper);
        UUID inTransit = insertShipment(fx.order, fx.partner, fx.branch, "IN_TRANSIT");

        mvc.perform(move(token, fx.warehouse, fx.product, inTransit, "IN", "5"))
                .andExpect(status().isUnprocessableEntity());
        assertThat(countMovements(fx.warehouse)).isZero();
    }

    @Test
    void receivingIntoWarehouseOfAnotherBranchIsRejected() throws Exception {
        Fixture fx = new Fixture();
        UUID otherBranch = insertBranch();
        UUID otherWarehouse = insertWarehouse(otherBranch);
        AccessContext bothBranches = new AccessContext(UUID.randomUUID(), sub(), Realm.INTERNAL, KEEPER,
                Set.of(fx.branch, otherBranch), Set.of(), Set.of(), Map.of());
        String token = register(bothBranches);

        mvc.perform(move(token, otherWarehouse, fx.product, fx.arrived, "IN", "5"))
                .andExpect(status().isUnprocessableEntity());
        assertThat(countMovements(otherWarehouse)).isZero();
    }

    @Test
    void concurrentIssuesNeverMakeStockNegative() throws Exception {
        Fixture fx = new Fixture();
        stock.move(fx.keeper, UUID.randomUUID(), new StockDtos.MovementWrite(fx.warehouse, fx.product, fx.arrived,
                StockMovementType.IN, new BigDecimal("10"), "nhap"));

        int workers = 20;
        ExecutorService pool = Executors.newFixedThreadPool(workers);
        CyclicBarrier start = new CyclicBarrier(workers);
        try {
            List<Future<Boolean>> results = new ArrayList<>();
            for (int i = 0; i < workers; i++) {
                results.add(pool.submit((Callable<Boolean>) () -> {
                    start.await();
                    try {
                        stock.move(fx.keeper, UUID.randomUUID(), new StockDtos.MovementWrite(fx.warehouse,
                                fx.product, null, StockMovementType.OUT, BigDecimal.ONE, "xuat"));
                        return true;
                    } catch (InsufficientStockException ex) {
                        return false;
                    }
                }));
            }
            int succeeded = 0;
            for (Future<Boolean> f : results) {
                if (f.get()) {
                    succeeded++;
                }
            }
            assertThat(succeeded).isEqualTo(10);
        } finally {
            pool.shutdownNow();
        }

        assertThat(balanceOf(fx.warehouse, fx.product)).isEqualByComparingTo("0");
        assertThat(countMovements(fx.warehouse)).isEqualTo(11);
    }

    @Test
    void databaseCheckBlocksNegativeBalanceEvenWithoutServiceLayer() {
        Fixture fx = new Fixture();
        insertStockBalance(fx.warehouse, fx.product, fx.branch, "1");

        assertThatThrownBy(() -> jdbc.update(
                "UPDATE stock_balance SET quantity = quantity - 2 WHERE warehouse_id = ? AND product_id = ?",
                fx.warehouse, fx.product))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder move(String token,
            UUID warehouse, UUID product, UUID shipment, String type, String quantity) {
        String shipmentJson = shipment == null ? "null" : "\"" + shipment + "\"";
        return post(API + "/stock-movements")
                .header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"warehouseId\":\"" + warehouse + "\",\"productId\":\"" + product
                        + "\",\"shipmentId\":" + shipmentJson + ",\"type\":\"" + type + "\",\"quantity\":\""
                        + quantity + "\",\"reference\":\"test\"}");
    }

    /** Chi nhánh, kho, lô hàng đã ARRIVED cùng chi nhánh, và thủ kho có phạm vi chi nhánh đó. */
    private final class Fixture {
        final UUID branch = insertBranch();
        final UUID partner = UUID.randomUUID();
        final UUID product = UUID.randomUUID();
        final UUID order = insertRefOrder(partner, branch, "USD");
        final UUID warehouse = insertWarehouse(branch);
        final UUID arrived = insertShipment(order, partner, branch, "ARRIVED");
        final AccessContext keeper = internal(sub(), KEEPER, branch);
    }
}
