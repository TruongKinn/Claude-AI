package vn.xnk.finance.ledger;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.messaging.IdempotentEventHandler;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.ref.RefOrderRepository;
import vn.xnk.finance.tax.TaxService;

/**
 * Chốt thuế FINAL khi lô hàng sang {@code CUSTOMS_CLEARANCE} (events.md: finance.shipments). Ngày chốt là ngày nghiệp vụ
 * của mốc sự kiện (occurredAt), giờ Asia/Ho_Chi_Minh. Điền hạn các đợt công nợ khi lô hàng {@code IN_TRANSIT} (mốc BL_DATE,
 * theo atd) và {@code ARRIVED} (mốc ARRIVAL_DATE, theo ata). Idempotent qua {@code processed_event}.
 */
@Component
public class ShipmentStatusConsumer {

    public static final String CONSUMER = "finance.shipments";
    public static final String LOGISTICS_TOPIC = "xnk.logistics.v1";
    static final String CLEARANCE = "CUSTOMS_CLEARANCE";
    static final String IN_TRANSIT = "IN_TRANSIT";
    static final String ARRIVED = "ARRIVED";
    /** Các trạng thái sau khi hàng tới: dùng để bù hạn khi bỏ lỡ sự kiện của mốc. */
    private static final Set<String> AFTER_ARRIVAL = Set.of(CLEARANCE, "DELIVERED", "CLOSED");

    private final IdempotentEventHandler idempotent;
    private final ObjectMapper json;
    private final TaxService tax;
    private final LedgerService ledger;
    private final RefOrderRepository orders;

    public ShipmentStatusConsumer(IdempotentEventHandler idempotent, ObjectMapper json, TaxService tax,
            LedgerService ledger, RefOrderRepository orders) {
        this.idempotent = idempotent;
        this.json = json;
        this.tax = tax;
        this.ledger = ledger;
        this.orders = orders;
    }

    @KafkaListener(topics = LOGISTICS_TOPIC, groupId = CONSUMER)
    @Transactional
    public void onMessage(String message) {
        JsonNode envelope = json.readTree(message);
        UUID eventId = UUID.fromString(envelope.path("eventId").asString());
        String eventType = envelope.path("eventType").asString();
        JsonNode payload = envelope.path("payload");
        Instant occurredAt = Instant.parse(envelope.path("occurredAt").asString());
        idempotent.handle(CONSUMER, eventId, () -> {
            if (!"shipment.status_changed".equals(eventType)) {
                return;
            }
            UUID orderId = UUID.fromString(payload.path("orderId").asString());
            String toStatus = payload.path("toStatus").asString();
            fillDueDates(orderId, toStatus, payload, occurredAt);
            if (CLEARANCE.equals(toStatus)) {
                tax.finalizeOrder(orderId, BusinessDates.businessDate(occurredAt));
            }
        });
    }

    /**
     * Sự kiện của chính mốc: lấy atd/ata, thiếu thì ngày xảy ra sự kiện. Trạng thái sau mốc chỉ bù hạn còn trống khi có atd/ata,
     * vì ngày xảy ra sự kiện khi đó không còn là ngày của mốc.
     */
    private void fillDueDates(UUID orderId, String toStatus, JsonNode payload, Instant occurredAt) {
        boolean departing = IN_TRANSIT.equals(toStatus);
        boolean arriving = ARRIVED.equals(toStatus);
        if ((departing || arriving) && !orders.existsById(orderId)) {
            throw new IllegalStateException("Chưa có đơn " + orderId + " ở finance: thử lại sau");
        }
        boolean afterArrival = AFTER_ARRIVAL.contains(toStatus);
        if (departing || arriving || afterArrival) {
            fill(orderId, DueTrigger.BL_DATE, payload.path("atd"), departing ? occurredAt : null);
        }
        if (arriving || afterArrival) {
            fill(orderId, DueTrigger.ARRIVAL_DATE, payload.path("ata"), arriving ? occurredAt : null);
        }
    }

    private void fill(UUID orderId, DueTrigger trigger, JsonNode actual, Instant fallback) {
        // OffsetDateTime nhận cả hậu tố Z lẫn độ lệch múi giờ (định dạng date-time của JSON Schema).
        Instant at = actual.isString() ? OffsetDateTime.parse(actual.asString()).toInstant() : fallback;
        if (at != null) {
            ledger.fillDueDates(orderId, trigger, BusinessDates.businessDate(at));
        }
    }
}
