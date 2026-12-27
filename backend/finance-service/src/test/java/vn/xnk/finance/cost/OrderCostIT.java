package vn.xnk.finance.cost;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.crypto.FieldCipher;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.finance.ledger.OrderApprovedConsumer;
import vn.xnk.finance.ledger.ShipmentStatusConsumer;
import vn.xnk.finance.support.FinanceIntegrationTest;
import vn.xnk.finance.support.TradeEvents;
import vn.xnk.finance.support.TradeEvents.Order;

/** Chi phí, giá vốn đơn nhập và lãi/lỗ đơn xuất qua API, từ sự kiện thật (F3). */
class OrderCostIT extends FinanceIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final LocalDate DAY = LocalDate.of(2026, 4, 1);

    @Autowired
    private OrderApprovedConsumer trade;

    @Autowired
    private ShipmentStatusConsumer logistics;

    private final UUID branch = UUID.randomUUID();
    private final UUID product = UUID.randomUUID();
    private String hs;
    private String token;

    @BeforeEach
    void fixtures() {
        hs = "HS" + suffix();
        insertRefTaxRate(hs, "IMPORT_DUTY", "0.10", LocalDate.of(2000, 1, 1), LocalDate.of(2026, 4, 30));
        insertRefTaxRate(hs, "IMPORT_DUTY", "0.20", LocalDate.of(2026, 5, 1), null);
        insertRefTaxRate(hs, "VAT", "0.10", LocalDate.of(2000, 1, 1), null);
        token = register(internal(sub(), Set.of("finance:view", "payment:record"), branch));
    }

    @Test
    void costIsConvertedAtItsDateEncryptedListedAndVoidedOnce() throws Exception {
        insertExchangeRate("THB", DAY.minusDays(1), "700", false);
        insertExchangeRate("THB", DAY.plusDays(3), "900", false);
        Order order = approve(Order.of("IMPORT", branch, DAY).line(product, hs, "1", "1000"), "1000");

        String body = addCost(token, order, "THB", "10.55", DAY.plusDays(1)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.baseAmount").value("7385.0000"))
                .andExpect(jsonPath("$.voided").value(false))
                .andReturn().getResponse().getContentAsString();
        String cost = JSON.readTree(body).path("id").asString();
        assertThat(jdbc.queryForObject("SELECT amount || base_amount FROM order_cost WHERE id = ?", String.class,
                UUID.fromString(cost))).startsWith(FieldCipher.PREFIX).doesNotContain("7385");
        assertThat(count("SELECT COUNT(*) FROM outbox_event WHERE event_type = 'audit.entry' AND key = ?", cost))
                .isEqualTo(1L);

        voidCost(token, order, cost).andExpect(status().isOk())
                .andExpect(jsonPath("$.voided").value(true)).andExpect(jsonPath("$.voidReason").value("Nhập nhầm"));
        voidCost(token, order, cost).andExpect(status().isConflict());
        fetch(token, "/orders/" + order.id() + "/costs").andExpect(jsonPath("$.length()").value(1));
        fetch(token, "/orders/" + order.id() + "/landed-cost").andExpect(jsonPath("$.costs").value("0.0000"));
    }

    @Test
    void invalidCostsAreRejected() throws Exception {
        Order order = approve(Order.of("EXPORT", branch, DAY).line(product, hs, "1", "1000"), "1000");

        addCost(token, order, "VND", "0", DAY).andExpect(status().isUnprocessableEntity());
        addCost(token, order, "VND", "1.00001", DAY).andExpect(status().isUnprocessableEntity());
        addCost(token, order, "XXX", "1", DAY).andExpect(status().isUnprocessableEntity());
        // Không có tỷ giá KRW nào đến ngày này.
        addCost(token, order, "KRW", "1", LocalDate.of(1990, 1, 1)).andExpect(status().isUnprocessableEntity());
        mvc.perform(post(API + "/orders/" + order.id() + "/costs").header("Authorization", "Bearer " + token)
                .contentType("application/json").content("{}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REQUIRED"));

        trade.onMessage(TradeEvents.cancelled(order));
        addCost(token, order, "VND", "1", DAY).andExpect(status().isUnprocessableEntity());
        assertThat(count("SELECT COUNT(*) FROM order_cost WHERE order_id = ?", order.id())).isZero();
    }

    @Test
    void anotherBranchGets404EverywhereAndAnotherOrdersCostIsNotFound() throws Exception {
        Order imported = approve(Order.of("IMPORT", branch, DAY).line(product, hs, "1", "1000"), "1000");
        Order exported = approve(Order.of("EXPORT", branch, DAY).line(product, hs, "1", "1000"), "1000");
        String cost = JSON.readTree(addCost(token, imported, "VND", "5", DAY).andReturn().getResponse()
                .getContentAsString()).path("id").asString();
        String outsider = register(internal(sub(), Set.of("finance:view", "payment:record"), UUID.randomUUID()));

        for (String path : new String[] {"/costs", "/landed-cost"}) {
            mvc.perform(get(API + "/orders/" + imported.id() + path).header("Authorization", "Bearer " + outsider))
                    .andExpect(status().isNotFound());
        }
        mvc.perform(get(API + "/orders/" + exported.id() + "/profit").header("Authorization", "Bearer " + outsider))
                .andExpect(status().isNotFound());
        addCost(outsider, imported, "VND", "5", DAY).andExpect(status().isNotFound());
        voidCost(outsider, imported, cost).andExpect(status().isNotFound());
        voidCost(token, exported, cost).andExpect(status().isNotFound());
        fetch(outsider, "/order-profits").andExpect(jsonPath("$.items.length()").value(0));
        assertThat(count("SELECT COUNT(*) FROM order_cost WHERE order_id = ? AND NOT voided", imported.id()))
                .isEqualTo(1L);
    }

    @Test
    void landedCostUsesTheOrderDateRateAndMovesFromEstimateToFinalDuty() throws Exception {
        insertExchangeRate("CNY", DAY, "3500", false);
        insertExchangeRate("CNY", LocalDate.of(2026, 5, 2), "4000", false);
        Order order = approve(Order.of("IMPORT", branch, DAY).currency("CNY")
                .line(product, hs, "10", "300.00").line(UUID.randomUUID(), hs, "4", "100.00"), "400.00");
        addCost(token, order, "VND", "100001", DAY).andExpect(status().isCreated());

        // Dòng 1: 1.050.000 + 75.000 + thuế 105.000; dòng 2: 350.000 + 25.001 + 35.000. VAT không tính.
        fetch(token, "/orders/" + order.id() + "/landed-cost")
                .andExpect(jsonPath("$.complete").value(true))
                .andExpect(jsonPath("$.taxStage").value("ESTIMATE"))
                .andExpect(jsonPath("$.goodsValue").value("1400000.0000"))
                .andExpect(jsonPath("$.importDuty").value("140000.0000"))
                .andExpect(jsonPath("$.landedTotal").value("1640001.0000"))
                .andExpect(jsonPath("$.lines[0].lineNo").value(1))
                .andExpect(jsonPath("$.lines[0].allocatedCost").value("75000.0000"))
                .andExpect(jsonPath("$.lines[0].landedUnitCost").value("123000.0000"))
                .andExpect(jsonPath("$.lines[1].allocatedCost").value("25001.0000"));

        // Thông quan 2/5: thuế suất 20%, tỷ giá 4000 -> 30 x 2 x 4000 + 10 x 2 x 4000.
        logistics.onMessage(TradeEvents.shipment(order, "CUSTOMS_CLEARANCE", Instant.parse("2026-05-02T02:00:00Z"),
                null, null));
        fetch(token, "/orders/" + order.id() + "/landed-cost")
                .andExpect(jsonPath("$.taxStage").value("FINAL"))
                .andExpect(jsonPath("$.goodsValue").value("1400000.0000"))
                .andExpect(jsonPath("$.importDuty").value("320000.0000"));
        mvc.perform(get(API + "/orders/" + order.id() + "/profit").header("Authorization", "Bearer " + token))
                .andExpect(status().isConflict());
    }

    @Test
    void profitUsesTheBranchAverageEvenOutsideTheCallersPartnerScope() throws Exception {
        Order first = approve(Order.of("IMPORT", branch, DAY).line(product, hs, "10", "1000"), "1000");
        approve(Order.of("IMPORT", branch, DAY.plusDays(1)).line(product, hs, "30", "6000"), "6000");
        // Không được tính: đơn sau ngày xuất, đơn đã hủy, đơn chi nhánh khác.
        approve(Order.of("IMPORT", branch, DAY.plusDays(3)).line(product, hs, "1", "900000"), "900000");
        trade.onMessage(TradeEvents.cancelled(
                approve(Order.of("IMPORT", branch, DAY).line(product, hs, "1", "900000"), "900000")));
        approve(Order.of("IMPORT", UUID.randomUUID(), DAY).line(product, hs, "1", "900000"), "900000");
        Order sale = approve(Order.of("EXPORT", branch, DAY.plusDays(2)).line(product, hs, "4", "2000"), "2000");
        addCost(token, sale, "VND", "230", DAY).andExpect(status().isCreated());
        String saleOnly = register(new AccessContext(UUID.randomUUID(), sub(), Realm.INTERNAL, Set.of("finance:view"),
                Set.of(branch), Set.of(sale.partner()), Set.of(), Map.of()));

        // Bình quân (1000 + 100 + 6000 + 600) / 40 = 192,5; giá vốn 770; lãi 2000 - 770 - 230.
        String body = fetch(saleOnly, "/orders/" + sale.id() + "/profit")
                .andExpect(jsonPath("$.complete").value(true))
                .andExpect(jsonPath("$.revenue").value("2000.0000"))
                .andExpect(jsonPath("$.costOfGoods").value("770.0000"))
                .andExpect(jsonPath("$.profit").value("1000.0000"))
                .andExpect(jsonPath("$.marginPercent").value("50.00"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain(first.id().toString()).doesNotContain(first.partner().toString());
        mvc.perform(get(API + "/orders/" + first.id() + "/landed-cost").header("Authorization", "Bearer " + saleOnly))
                .andExpect(status().isNotFound());
        mvc.perform(get(API + "/orders/" + sale.id() + "/landed-cost").header("Authorization", "Bearer " + token))
                .andExpect(status().isConflict());
    }

    @Test
    void cancelledOrdersReportNoRevenueGoodsValueOrProfit() throws Exception {
        Order imported = approve(Order.of("IMPORT", branch, DAY).line(product, hs, "10", "1000"), "1000");
        Order sale = approve(Order.of("EXPORT", branch, DAY).line(product, hs, "1", "500"), "500");
        addCost(token, sale, "VND", "30", DAY).andExpect(status().isCreated());
        fetch(token, "/orders/" + sale.id() + "/profit").andExpect(jsonPath("$.complete").value(true));
        trade.onMessage(TradeEvents.cancelled(sale));

        fetch(token, "/orders/" + sale.id() + "/profit")
                .andExpect(jsonPath("$.complete").value(false))
                .andExpect(jsonPath("$.revenue").value("0.0000"))
                .andExpect(jsonPath("$.costs").value("30.0000"))
                .andExpect(jsonPath("$.costOfGoods").value((Object) null))
                .andExpect(jsonPath("$.profit").value((Object) null))
                .andExpect(jsonPath("$.marginPercent").value((Object) null));

        // Đợt đã thu một phần không bị hủy theo đơn: vẫn là doanh thu đã ghi sổ, nhưng không kết luận lãi/lỗ.
        jdbc.update("UPDATE account_item SET status = 'PARTIAL' WHERE order_id = ?", sale.id());
        fetch(token, "/orders/" + sale.id() + "/profit")
                .andExpect(jsonPath("$.revenue").value("500.0000"))
                .andExpect(jsonPath("$.complete").value(false))
                .andExpect(jsonPath("$.profit").value((Object) null));

        trade.onMessage(TradeEvents.cancelled(imported));
        fetch(token, "/orders/" + imported.id() + "/landed-cost")
                .andExpect(jsonPath("$.complete").value(false))
                .andExpect(jsonPath("$.taxStage").value("NONE"))
                .andExpect(jsonPath("$.goodsValue").value("0.0000"))
                .andExpect(jsonPath("$.landedTotal").value("0.0000"))
                .andExpect(jsonPath("$.lines.length()").value(0));
    }

    @Test
    void missingImportsAndOrdersWithoutLinesAreIncomplete() throws Exception {
        Order sale = approve(Order.of("EXPORT", branch, DAY).line(product, hs, "4", "2000"), "2000");
        fetch(token, "/orders/" + sale.id() + "/profit")
                .andExpect(jsonPath("$.complete").value(false))
                .andExpect(jsonPath("$.costOfGoods").value((Object) null))
                .andExpect(jsonPath("$.profit").value((Object) null))
                .andExpect(jsonPath("$.marginPercent").value((Object) null))
                .andExpect(jsonPath("$.missingCostProductIds[0]").value(product.toString()));

        UUID old = insertRefOrder("DH-" + suffix(), UUID.randomUUID(), branch, "USD", "IMPORT");
        fetch(token, "/orders/" + old + "/landed-cost")
                .andExpect(jsonPath("$.complete").value(false))
                .andExpect(jsonPath("$.taxStage").value("NONE"))
                .andExpect(jsonPath("$.lines.length()").value(0));
    }

    @Test
    void profitListIsNewestFirstPagedAndFiltered() throws Exception {
        approve(Order.of("IMPORT", branch, DAY).line(product, hs, "10", "1000"), "1000");
        Order early = approve(Order.of("EXPORT", branch, DAY).line(product, hs, "1", "500"), "500");
        Order late = approve(Order.of("EXPORT", branch, DAY.plusDays(5)).line(product, hs, "1", "500"), "500");
        Order sameDay = approve(Order.of("EXPORT", branch, DAY).line(product, hs, "1", "500"), "500");
        trade.onMessage(TradeEvents.cancelled(
                approve(Order.of("EXPORT", branch, DAY).line(product, hs, "1", "500"), "500")));
        UUID undated = insertRefOrder("DH-" + suffix(), UUID.randomUUID(), branch, "USD", "EXPORT");

        java.util.List<String> seen = new java.util.ArrayList<>();
        String cursor = "";
        do {
            var page = JSON.readTree(fetch(token, "/order-profits?limit=1" + cursor).andReturn().getResponse()
                    .getContentAsString());
            page.path("items").forEach(i -> seen.add(i.path("orderId").asString()));
            cursor = page.path("nextCursor").isNull() ? null : "&cursor=" + page.path("nextCursor").asString();
        } while (cursor != null && seen.size() < 10);

        assertThat(seen).hasSize(4).startsWith(late.id().toString()).endsWith(undated.toString())
                .contains(early.id().toString(), sameDay.id().toString());
        fetch(token, "/order-profits?from=" + DAY.plusDays(1) + "&to=" + DAY.plusDays(5))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].profit").value("390.0000"))
                .andExpect(jsonPath("$.nextCursor").value((Object) null));
        fetch(token, "/order-profits?partnerId=" + early.partner() + "&branchId=" + branch)
                .andExpect(jsonPath("$.items.length()").value(1));
        mvc.perform(get(API + "/order-profits?cursor=abc").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    private Order approve(Order order, String total) {
        trade.onMessage(TradeEvents.approved(order, total));
        return order;
    }

    private ResultActions fetch(String bearer, String path) throws Exception {
        return mvc.perform(get(API + path).header("Authorization", "Bearer " + bearer)).andExpect(status().isOk());
    }

    private ResultActions addCost(String bearer, Order order, String currency, String amount, LocalDate date)
            throws Exception {
        return mvc.perform(post(API + "/orders/" + order.id() + "/costs").header("Authorization", "Bearer " + bearer)
                .header("Idempotency-Key", UUID.randomUUID().toString()).contentType("application/json")
                .content(JSON.writeValueAsString(Map.of("costType", "FREIGHT", "currency", currency, "amount", amount,
                        "costDate", date.toString()))));
    }

    private ResultActions voidCost(String bearer, Order order, String cost) throws Exception {
        return mvc.perform(post(API + "/orders/" + order.id() + "/costs/" + cost + "/void")
                .header("Authorization", "Bearer " + bearer).contentType("application/json")
                .content("{\"reason\":\"Nhập nhầm\"}"));
    }
}
