package vn.xnk.finance.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * Consumer của finance-service (events.md mục 4): {@code order.approved} tạo công nợ và thuế ESTIMATE; {@code
 * shipment.status_changed} sang CUSTOMS_CLEARANCE chốt thuế FINAL; sự kiện trùng không được xử lý hai lần.
 */
class FinanceConsumersIT extends FinanceIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired
    private OrderApprovedConsumer orderApproved;

    @Autowired
    private ShipmentStatusConsumer shipmentStatus;

    @Test
    void orderApprovedCreatesTheReceivableAndAnEstimateOfEachTax() {
        Order order = approve();

        assertThat(count("SELECT COUNT(*) FROM account_item WHERE order_id = ? AND kind = 'AR' AND status = 'OPEN' "
                + "AND rate_id IS NOT NULL", order.orderId())).isEqualTo(1L);
        String[] receivable = jdbc.queryForObject("SELECT original_amount, outstanding_amount FROM account_item "
                + "WHERE order_id = ? AND kind = 'AR'", (rs, i) -> new String[] {rs.getString(1), rs.getString(2)},
                order.orderId());
        assertThat(dec(receivable[0])).isEqualByComparingTo("1000.0000");
        assertThat(dec(receivable[1])).isEqualByComparingTo("1000.0000");
        assertThat(count("SELECT COUNT(*) FROM tax_calculation WHERE order_id = ? AND stage = 'ESTIMATE' "
                + "AND tax_rate_id IS NOT NULL", order.orderId())).isEqualTo(2L);
        assertThat(dec(jdbc.queryForObject("SELECT tax_amount FROM tax_calculation WHERE order_id = ? AND tax_type = 'IMPORT_DUTY'",
                String.class, order.orderId()))).isEqualByComparingTo("100.00");
        assertThat(dec(jdbc.queryForObject("SELECT tax_amount FROM tax_calculation WHERE order_id = ? AND tax_type = 'VAT'",
                String.class, order.orderId()))).isEqualByComparingTo("110.00");
    }

    @Test
    void customsClearanceFinalizesTheTaxAndKeepsTheEstimate() {
        Order order = approve();

        shipmentStatus.onMessage(shipmentEvent(order, "ARRIVED", "CUSTOMS_CLEARANCE"));

        assertThat(count("SELECT COUNT(*) FROM tax_calculation WHERE order_id = ? AND stage = 'FINAL' "
                + "AND tax_rate_id IS NOT NULL", order.orderId())).isEqualTo(2L);
        assertThat(count("SELECT COUNT(*) FROM tax_calculation WHERE order_id = ? AND stage = 'ESTIMATE'",
                order.orderId())).isEqualTo(2L);
    }

    @Test
    void otherShipmentStatusesDoNotFinalizeTax() {
        Order order = approve();

        shipmentStatus.onMessage(shipmentEvent(order, "BOOKED", "IN_TRANSIT"));

        assertThat(count("SELECT COUNT(*) FROM tax_calculation WHERE order_id = ? AND stage = 'FINAL'",
                order.orderId())).isZero();
    }

    @Test
    void duplicateDeliveriesAreNotProcessedTwice() {
        Order order = approve();
        String approvedMessage = orderApprovedMessage(order);
        orderApproved.onMessage(approvedMessage);
        orderApproved.onMessage(approvedMessage);

        String clearance = shipmentEvent(order, "ARRIVED", "CUSTOMS_CLEARANCE");
        shipmentStatus.onMessage(clearance);
        shipmentStatus.onMessage(clearance);

        assertThat(count("SELECT COUNT(*) FROM account_item WHERE order_id = ?", order.orderId())).isEqualTo(1L);
        assertThat(count("SELECT COUNT(*) FROM tax_calculation WHERE order_id = ? AND stage = 'ESTIMATE'",
                order.orderId())).isEqualTo(2L);
        assertThat(count("SELECT COUNT(*) FROM tax_calculation WHERE order_id = ? AND stage = 'FINAL'",
                order.orderId())).isEqualTo(2L);
        assertThat(count("SELECT COUNT(*) FROM processed_event WHERE consumer = 'finance.orders' AND event_id = ?",
                order.eventId())).isEqualTo(1L);
    }

    /** Đơn duyệt có một dòng hàng; biểu thuế nhập khẩu 10% và VAT 10% có hiệu lực từ lâu, tỷ giá USD hôm nay. */
    private Order approve() {
        LocalDate today = LocalDate.now(BusinessDates.ZONE);
        String hs = "HS" + suffix();
        insertRefTaxRate(hs, "IMPORT_DUTY", "0.10", LocalDate.of(2000, 1, 1), null);
        insertRefTaxRate(hs, "VAT", "0.10", LocalDate.of(2000, 1, 1), null);
        insertExchangeRate("USD", today, "25000", false);
        Order order = new Order(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), hs, today);
        orderApproved.onMessage(orderApprovedMessage(order));
        return order;
    }

    private String orderApprovedMessage(Order order) {
        Map<String, Object> line = Map.of("productId", UUID.randomUUID().toString(), "hsCode", order.hsCode(),
                "quantity", "2", "lineTotal", "1000.00");
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("orderId", order.orderId().toString());
        payload.put("no", "DH-" + suffix());
        payload.put("partnerId", order.partnerId().toString());
        payload.put("branchId", order.branchId().toString());
        payload.put("currency", "USD");
        payload.put("direction", "EXPORT");
        payload.put("totalAmount", "1000.00");
        payload.put("orderDate", order.orderDate().toString());
        payload.put("lines", List.of(line));
        return envelope(order.eventId(), "order.approved", "Order", order.orderId(), payload);
    }

    private String shipmentEvent(Order order, String from, String to) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("shipmentId", UUID.randomUUID().toString());
        payload.put("no", "LH-" + suffix());
        payload.put("orderId", order.orderId().toString());
        payload.put("partnerId", order.partnerId().toString());
        payload.put("branchId", order.branchId().toString());
        payload.put("fromStatus", from);
        payload.put("toStatus", to);
        return envelope(UUID.randomUUID(), "shipment.status_changed", "Shipment", UUID.randomUUID(), payload);
    }

    private static String envelope(UUID eventId, String type, String aggregateType, UUID aggregateId,
            Map<String, Object> payload) {
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("eventId", eventId.toString());
        envelope.put("eventType", type);
        envelope.put("schemaVersion", 1);
        envelope.put("occurredAt", Instant.now().toString());
        envelope.put("aggregateType", aggregateType);
        envelope.put("aggregateId", aggregateId.toString());
        envelope.put("traceId", null);
        Map<String, Object> actor = new LinkedHashMap<>();
        actor.put("userId", null);
        actor.put("branchId", null);
        actor.put("partnerId", null);
        actor.put("system", "trade-service");
        envelope.put("actor", actor);
        envelope.put("payload", payload);
        try {
            return JSON.writeValueAsString(envelope);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    /** Dữ liệu một đơn: id đơn, id sự kiện duyệt, đối tác, chi nhánh, mã HS và ngày. */
    private record Order(UUID orderId, UUID eventId, UUID partnerId, UUID branchId, String hsCode, LocalDate orderDate) {
    }
}
