package vn.xnk.trade.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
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

    @Test
    void departureFillsTheShippedDateOfTheLcFromAtdAsABusinessDate() {
        UUID order = approvedOrder();
        UUID linked = lcOf(order, order, "ISSUED", null);
        UUID unlinked = lcOf(order, null, "ISSUED", null);

        // 18:30Z ngày 17 là 01:30 ngày 18 giờ Việt Nam.
        consumer.onLogisticsEvent(departure(UUID.randomUUID(), order, "2026-12-17T18:30:00Z"));

        assertThat(shippedDate(linked)).isEqualTo(LocalDate.of(2026, 12, 18));
        assertThat(shippedDate(unlinked)).as("đơn đã có L/C riêng").isNull();
        assertThat(statusOf(order)).isEqualTo("IN_FULFILLMENT");
        assertThat(versionOf("letter_of_credit", linked)).as("ETag phải đổi").isEqualTo(1);
    }

    @Test
    void withoutAtdTheEventTimeIsUsedAndTheOnlyUnlinkedIssuedLcIsFilled() {
        UUID order = approvedOrder();
        UUID unlinked = lcOf(order, null, "ISSUED", null);

        consumer.onLogisticsEvent(event(UUID.randomUUID(), order, "BOOKED", "IN_TRANSIT"));

        assertThat(shippedDate(unlinked)).isEqualTo(LocalDate.of(2026, 12, 18));
    }

    @Test
    void aSecondShipmentOrAManualDateIsNeverOverwritten() {
        UUID order = approvedOrder();
        UUID manual = lcOf(order, order, "ISSUED", LocalDate.of(2026, 12, 1));
        UUID empty = lcOf(order, order, "ISSUED", null);

        consumer.onLogisticsEvent(departure(UUID.randomUUID(), order, "2026-12-10T03:00:00Z"));
        consumer.onLogisticsEvent(departure(UUID.randomUUID(), order, "2026-12-15T03:00:00Z"));

        assertThat(shippedDate(manual)).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(shippedDate(empty)).isEqualTo(LocalDate.of(2026, 12, 10));
    }

    @Test
    void ambiguousUnlinkedLcsAndOtherStatusesAreLeftAlone() {
        UUID order = approvedOrder();
        UUID first = lcOf(order, null, "ISSUED", null);
        UUID second = lcOf(order, null, "ISSUED", null);
        UUID other = approvedOrder();
        UUID waiting = lcOf(other, other, "ISSUED", null);

        consumer.onLogisticsEvent(departure(UUID.randomUUID(), order, "2026-12-10T03:00:00Z"));
        consumer.onLogisticsEvent(event(UUID.randomUUID(), other, "PLANNED", "BOOKED"));

        assertThat(shippedDate(first)).isNull();
        assertThat(shippedDate(second)).isNull();
        assertThat(shippedDate(waiting)).isNull();
    }

    private UUID lcOf(UUID orderOfContract, UUID linkedOrder, String status, LocalDate shipped) {
        UUID contract = jdbc.queryForObject("SELECT contract_id FROM trade_order WHERE id = ?", UUID.class,
                orderOfContract);
        return insertLc(contract, linkedOrder, status, LocalDate.of(2027, 1, 31), LocalDate.of(2027, 2, 28), shipped);
    }

    private LocalDate shippedDate(UUID lc) {
        return jdbc.queryForObject("SELECT shipped_date FROM letter_of_credit WHERE id = ?", LocalDate.class, lc);
    }

    private static String departure(UUID eventId, UUID order, String atd) {
        return event(eventId, order, "BOOKED", "IN_TRANSIT")
                .replace("\"toStatus\":\"IN_TRANSIT\"", "\"toStatus\":\"IN_TRANSIT\",\"atd\":\"" + atd + "\"");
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
