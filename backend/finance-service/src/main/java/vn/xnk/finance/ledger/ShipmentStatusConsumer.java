package vn.xnk.finance.ledger;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.messaging.IdempotentEventHandler;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.tax.TaxService;

/**
 * Chốt thuế FINAL khi lô hàng sang {@code CUSTOMS_CLEARANCE} (events.md: finance.shipments). Ngày chốt là ngày nghiệp vụ
 * của mốc sự kiện (occurredAt), giờ Asia/Ho_Chi_Minh. Idempotent qua {@code processed_event}.
 */
@Component
public class ShipmentStatusConsumer {

    public static final String CONSUMER = "finance.shipments";
    public static final String LOGISTICS_TOPIC = "xnk.logistics.v1";
    static final String CLEARANCE = "CUSTOMS_CLEARANCE";

    private final IdempotentEventHandler idempotent;
    private final ObjectMapper json;
    private final TaxService tax;

    public ShipmentStatusConsumer(IdempotentEventHandler idempotent, ObjectMapper json, TaxService tax) {
        this.idempotent = idempotent;
        this.json = json;
        this.tax = tax;
    }

    @KafkaListener(topics = LOGISTICS_TOPIC, groupId = CONSUMER)
    @Transactional
    public void onMessage(String message) {
        JsonNode envelope = json.readTree(message);
        UUID eventId = UUID.fromString(envelope.path("eventId").asString());
        String eventType = envelope.path("eventType").asString();
        JsonNode payload = envelope.path("payload");
        java.time.Instant occurredAt = java.time.Instant.parse(envelope.path("occurredAt").asString());
        idempotent.handle(CONSUMER, eventId, () -> {
            if ("shipment.status_changed".equals(eventType) && CLEARANCE.equals(payload.path("toStatus").asString())) {
                UUID orderId = UUID.fromString(payload.path("orderId").asString());
                LocalDate clearance = BusinessDates.businessDate(occurredAt);
                tax.finalizeOrder(orderId, clearance);
            }
        });
    }
}
