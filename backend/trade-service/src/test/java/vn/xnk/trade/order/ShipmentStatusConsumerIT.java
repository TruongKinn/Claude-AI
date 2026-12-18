package vn.xnk.trade.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.trade.support.TradeIntegrationTest;

/**
 * contracts/events.md mục 4 (group {@code trade.shipments}): {@code shipment.status_changed} đưa đơn
 * APPROVED sang IN_FULFILLMENT, và DELIVERED hoặc CLOSED sang COMPLETED. Idempotent theo eventId (R10, events.md mục 5).
 */
class ShipmentStatusConsumerIT extends TradeIntegrationTest {

    private static final String CONSUMER = "trade.shipments";

    @Autowired
    private ShipmentStatusConsumer consumer;

    @Test
    void firstShipmentMovementStartsFulfilment() {
        UUID order = approvedOrder();

        consumer.onLogisticsEvent(event(UUID.randomUUID(), order, "PLANNED", "BOOKED"));

        assertThat(statusOf(order)).isEqualTo("IN_FULFILLMENT");
    }

    @Test
    void deliveredShipmentCompletesTheOrder() {
        UUID order = approvedOrder();
        consumer.onLogisticsEvent(event(UUID.randomUUID(), order, "PLANNED", "BOOKED"));

        consumer.onLogisticsEvent(event(UUID.randomUUID(), order, "CUSTOMS_CLEARANCE", "DELIVERED"));

        assertThat(statusOf(order)).isEqualTo("COMPLETED");
    }

    @Test
    void deliveryOfAnApprovedOrderPassesThroughFulfilment() {
        UUID order = approvedOrder();

        consumer.onLogisticsEvent(event(UUID.randomUUID(), order, "CUSTOMS_CLEARANCE", "DELIVERED"));

        assertThat(statusOf(order)).isEqualTo("COMPLETED");
    }

    @Test
    void replayedEventIsAppliedOnlyOnce() {
        UUID order = approvedOrder();
        UUID eventId = UUID.randomUUID();
        String message = event(eventId, order, "PLANNED", "BOOKED");

        consumer.onLogisticsEvent(message);
        consumer.onLogisticsEvent(message);

        assertThat(statusOf(order)).isEqualTo("IN_FULFILLMENT");
        assertThat(count("SELECT count(*) FROM processed_event WHERE consumer = ? AND event_id = ?", CONSUMER,
                eventId)).isEqualTo(1);
    }

    @Test
    void cancelledShipmentLeavesTheOrderAsItIs() {
        UUID order = approvedOrder();

        consumer.onLogisticsEvent(event(UUID.randomUUID(), order, "PLANNED", "CANCELLED"));

        assertThat(statusOf(order)).isEqualTo("APPROVED");
    }

    @Test
    void orderNotYetApprovedIsLeftAlone() {
        UUID order = orderIn("SUBMITTED");

        consumer.onLogisticsEvent(event(UUID.randomUUID(), order, "PLANNED", "BOOKED"));

        assertThat(statusOf(order)).isEqualTo("SUBMITTED");
    }

    @Test
    void eventBeforeTheOrderExistsIsRetriedNotSkipped() {
        UUID unknownOrder = UUID.randomUUID();

        assertThatThrownBy(() -> consumer.onLogisticsEvent(
                event(UUID.randomUUID(), unknownOrder, "PLANNED", "BOOKED")))
                .isInstanceOf(IllegalStateException.class);
    }

    private UUID approvedOrder() {
        return orderIn("APPROVED");
    }

    private UUID orderIn(String status) {
        UUID branch = insertBranch();
        UUID partner = insertPartner();
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        return insertOrder(contract, partner, branch, "USD", status, UUID.randomUUID());
    }

    private String statusOf(UUID order) {
        return jdbc.queryForObject("SELECT status FROM trade_order WHERE id = ?", String.class, order);
    }

    private static String event(UUID eventId, UUID order, String from, String to) {
        UUID shipment = UUID.randomUUID();
        return """
                {"eventId":"%s","eventType":"shipment.status_changed","schemaVersion":1,
                 "occurredAt":"2026-12-18T08:00:00Z","aggregateType":"Shipment","aggregateId":"%s",
                 "traceId":null,"actor":{"userId":null,"branchId":null,"partnerId":null,"system":"logistics"},
                 "payload":{"shipmentId":"%s","no":"SH-T-1","orderId":"%s","partnerId":"%s","branchId":"%s",
                            "fromStatus":"%s","toStatus":"%s"}}
                """.formatted(eventId, shipment, shipment, order, UUID.randomUUID(), UUID.randomUUID(), from, to);
    }
}
