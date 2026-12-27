package vn.xnk.finance.ledger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import vn.xnk.finance.support.FinanceIntegrationTest;
import vn.xnk.finance.support.TradeEvents;
import vn.xnk.finance.support.TradeEvents.Order;

/** Đợt công nợ từ order.approved, hạn theo mốc lô hàng, đối soát và hủy qua nhiều đợt (F1). */
class InstallmentLedgerIT extends FinanceIntegrationTest {

    private static final LocalDate ORDERED = LocalDate.of(2026, 3, 1);

    @Autowired
    private OrderApprovedConsumer trade;

    @Autowired
    private ShipmentStatusConsumer logistics;

    private String hs;

    @BeforeEach
    void taxRates() {
        hs = "HS" + suffix();
        insertRefTaxRate(hs, "IMPORT_DUTY", "0.10", LocalDate.of(2000, 1, 1), null);
        insertRefTaxRate(hs, "VAT", "0.10", LocalDate.of(2000, 1, 1), null);
    }

    @Test
    void termsBecomeInstallmentsAndRedeliveryAddsNothing() {
        insertExchangeRate("SGD", ORDERED, "19000.5", false);
        Order order = threeTerms().currency("SGD");
        trade.onMessage(TradeEvents.approved(order, "100.0001"));
        trade.onMessage(TradeEvents.approved(order, "100.0001"));

        List<Map<String, Object>> rows = items(order);
        assertThat(rows).extracting(r -> dec(r.get("original_amount")).toPlainString())
                .containsExactly("33.3300", "33.3300", "33.3401");
        assertThat(rows).extracting(r -> r.get("installment_no")).containsExactly(1, 2, 3);
        assertThat(rows).extracting(r -> r.get("installment_count")).containsOnly(3);
        assertThat(rows).extracting(r -> r.get("due_trigger")).containsExactly("ORDER_DATE", "BL_DATE", "ARRIVAL_DATE");
        assertThat(due(order)).containsExactly(ORDERED.plusDays(10), null, null);
        // Tổng VND của các đợt đúng bằng VND của cả đơn: 100.0001 x 19000.5 = 1900051.90...
        assertThat(rows.stream().map(r -> dec(r.get("base_amount"))).reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("1900052");
        assertThat(count("SELECT COUNT(*) FROM ref_order_line WHERE order_id = ?", order.id())).isEqualTo(1L);
        assertThat(jdbc.queryForObject("SELECT order_date FROM ref_order WHERE id = ?", LocalDate.class, order.id()))
                .isEqualTo(ORDERED);
    }

    @Test
    void departureAndArrivalFillTheirInstallmentsOnce() {
        Order order = approve(threeTerms(), "300");

        // 20:00Z là 03:00 hôm sau ở Việt Nam: ngày nghiệp vụ là 6/3.
        logistics.onMessage(TradeEvents.shipment(order, "IN_TRANSIT", Instant.parse("2026-03-09T00:00:00Z"),
                "2026-03-05T20:00:00Z", null));
        assertThat(due(order)).containsExactly(ORDERED.plusDays(10), LocalDate.of(2026, 3, 6).plusDays(30), null);

        // Lô thứ hai của cùng đơn không đổi hạn đã có; ata trống thì lấy ngày xảy ra sự kiện.
        logistics.onMessage(TradeEvents.shipment(order, "IN_TRANSIT", Instant.parse("2026-03-20T00:00:00Z"),
                "2026-03-20T00:00:00Z", null));
        logistics.onMessage(TradeEvents.shipment(order, "ARRIVED", Instant.parse("2026-04-01T02:00:00Z"),
                "2026-03-05T20:00:00Z", null));
        logistics.onMessage(TradeEvents.shipment(order, "ARRIVED", Instant.parse("2026-04-20T02:00:00Z"), null,
                "2026-04-20T02:00:00Z"));
        assertThat(due(order)).containsExactly(ORDERED.plusDays(10), LocalDate.of(2026, 4, 5),
                LocalDate.of(2026, 4, 1).plusDays(60));
    }

    @Test
    void missedDepartureIsFilledLaterOnlyWhenAtdIsKnown() {
        Order known = approve(threeTerms(), "300");
        logistics.onMessage(TradeEvents.shipment(known, "ARRIVED", Instant.parse("2026-04-01T02:00:00Z"),
                "2026-03-05T02:00:00Z", "2026-03-31T02:00:00Z"));
        assertThat(due(known)).containsExactly(ORDERED.plusDays(10), LocalDate.of(2026, 4, 4),
                LocalDate.of(2026, 5, 30));

        Order unknown = approve(threeTerms(), "300");
        logistics.onMessage(TradeEvents.shipment(unknown, "ARRIVED", Instant.parse("2026-04-01T02:00:00Z"), null, null));
        assertThat(due(unknown).get(1)).isNull();
    }

    @Test
    void shipmentEventBeforeTheOrderIsRetriedOnlyForTheTwoMilestones() {
        Order order = threeTerms();
        String departed = TradeEvents.shipment(order, "IN_TRANSIT", Instant.parse("2026-03-05T02:00:00Z"), null, null);

        assertThatThrownBy(() -> logistics.onMessage(departed)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> logistics.onMessage(TradeEvents.shipment(order, "ARRIVED", Instant.now(), null, null)))
                .isInstanceOf(IllegalStateException.class);
        logistics.onMessage(TradeEvents.shipment(order, "BOOKED", Instant.now(), null, null));

        approve(order, "300");
        logistics.onMessage(departed);
        assertThat(due(order).get(1)).isEqualTo(LocalDate.of(2026, 4, 4));
    }

    @Test
    void reconciliationPaysEarliestDueFirstAndUndatedLast() throws Exception {
        Order order = approve(Order.of("EXPORT", UUID.randomUUID(), ORDERED).line(UUID.randomUUID(), hs, "1", "300")
                .term("40", "BL_DATE", 0).term("30", "ORDER_DATE", 30).term("30", "ORDER_DATE", 5), "300");
        String token = register(internal(sub(), Set.of("payment:record"), order.branch()));

        upload(token, order, "100");
        assertThat(state(order)).containsExactly("OPEN:120", "PARTIAL:80", "SETTLED:0");

        // Trả vượt: phân bổ hết số còn lại, phần thừa chỉ nằm ở thanh toán như trước.
        upload(token, order, "250");
        assertThat(state(order)).containsExactly("SETTLED:0", "SETTLED:0", "SETTLED:0");
        assertThat(count("SELECT COUNT(*) FROM payment WHERE partner_id = ?", order.partner())).isEqualTo(2L);
        assertThat(count("SELECT COUNT(*) FROM payment_allocation WHERE partner_id = ?", order.partner())).isEqualTo(4L);
    }

    @Test
    void cancellingTheOrderCancelsEveryOpenInstallment() {
        Order order = approve(threeTerms(), "300");
        trade.onMessage(TradeEvents.cancelled(order));

        assertThat(items(order)).extracting(r -> r.get("status")).containsOnly("CANCELLED").hasSize(3);
        logistics.onMessage(TradeEvents.shipment(order, "IN_TRANSIT", Instant.now(), null, null));
        assertThat(due(order).get(1)).isNull();
    }

    private Order threeTerms() {
        return Order.of("EXPORT", UUID.randomUUID(), ORDERED).line(UUID.randomUUID(), hs, "2", "300")
                .term("33.33", "ORDER_DATE", 10).term("33.33", "BL_DATE", 30).term("33.34", "ARRIVAL_DATE", 60);
    }

    private Order approve(Order order, String total) {
        trade.onMessage(TradeEvents.approved(order, total));
        return order;
    }

    private void upload(String token, Order order, String amount) throws Exception {
        String csv = "order_no,amount,currency,paid_at\n" + order.no() + "," + amount + ",VND,2026-03-02T03:00:00Z\n";
        mvc.perform(multipart(API + "/reconciliation-files")
                        .file(new MockMultipartFile("file", "r.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8)))
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.matchedRows").value(1));
    }

    private List<Map<String, Object>> items(Order order) {
        return jdbc.queryForList("SELECT * FROM account_item WHERE order_id = ? ORDER BY installment_no", order.id());
    }

    private List<LocalDate> due(Order order) {
        return jdbc.query("SELECT due_date FROM account_item WHERE order_id = ? ORDER BY installment_no",
                (rs, i) -> rs.getObject(1, LocalDate.class), order.id());
    }

    private List<String> state(Order order) {
        return items(order).stream().map(r -> r.get("status") + ":"
                + dec(r.get("outstanding_amount")).setScale(0).toPlainString()).toList();
    }
}
