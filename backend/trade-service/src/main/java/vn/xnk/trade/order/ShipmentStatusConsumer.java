package vn.xnk.trade.order;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.messaging.IdempotentEventHandler;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.trade.lc.LcShipmentService;

/**
 * Tiêu thụ {@code shipment.status_changed} từ {@code xnk.logistics.v1} và đưa đơn sang tiến độ giao nhận
 * (contracts/events.md mục 4, group {@code trade.shipments}; data-model.md mục 2):
 * <ul>
 *   <li>Lô hàng đổi sang bất kỳ trạng thái nào trừ CANCELLED: đơn APPROVED chuyển sang IN_FULFILLMENT.</li>
 *   <li>Lô hàng sang DELIVERED hoặc CLOSED: đơn chuyển sang COMPLETED.</li>
 *   <li>Lô hàng sang IN_TRANSIT: điền ngày giao hàng của L/C còn trống (xem {@link LcShipmentService}).</li>
 * </ul>
 * Đơn ở trạng thái khác (chưa duyệt, đã hủy) được bỏ qua có ghi log. Sự kiện đến trước đơn ném lỗi để Kafka thử lại,
 * không bỏ qua. Idempotent theo eventId qua {@code processed_event}.
 */
@Component
public class ShipmentStatusConsumer {

    public static final String GROUP = "trade.shipments";
    public static final String LOGISTICS_TOPIC = "xnk.logistics.v1";
    static final String EVENT_TYPE = "shipment.status_changed";
    private static final String IN_TRANSIT = "IN_TRANSIT";

    private static final Logger log = LoggerFactory.getLogger(ShipmentStatusConsumer.class);

    private final IdempotentEventHandler idempotent;
    private final TradeOrderRepository orders;
    private final LcShipmentService lcShipments;
    private final ObjectMapper json;

    public ShipmentStatusConsumer(IdempotentEventHandler idempotent, TradeOrderRepository orders,
            LcShipmentService lcShipments, ObjectMapper json) {
        this.idempotent = idempotent;
        this.orders = orders;
        this.lcShipments = lcShipments;
        this.json = json;
    }

    @KafkaListener(topics = LOGISTICS_TOPIC, groupId = GROUP)
    public void onLogisticsEvent(String message) {
        JsonNode envelope = json.readTree(message);
        if (!EVENT_TYPE.equals(envelope.path("eventType").asString())) {
            return;
        }
        UUID eventId = UUID.fromString(envelope.path("eventId").asString());
        JsonNode payload = envelope.path("payload");
        idempotent.handle(GROUP, eventId, () -> {
            TradeOrder order = advance(payload);
            if (order != null && isMoving(order) && IN_TRANSIT.equals(payload.path("toStatus").asString())) {
                lcShipments.markShipped(order.getContractId(), order.getId(), shippedDate(envelope));
            }
        });
    }

    private static boolean isMoving(TradeOrder order) {
        return order.getStatus() == OrderStatus.IN_FULFILLMENT || order.getStatus() == OrderStatus.COMPLETED;
    }

    /** Ngày nghiệp vụ của giờ khởi hành thực tế (atd); thiếu thì lấy thời điểm xảy ra sự kiện. */
    static LocalDate shippedDate(JsonNode envelope) {
        JsonNode atd = envelope.path("payload").path("atd");
        JsonNode instant = atd.isMissingNode() || atd.isNull() ? envelope.path("occurredAt") : atd;
        return BusinessDates.businessDate(OffsetDateTime.parse(instant.asString()).toInstant());
    }

    /** Trả đơn đã xét, hoặc null khi sự kiện không tác động tới đơn. */
    private TradeOrder advance(JsonNode payload) {
        UUID orderId = UUID.fromString(payload.path("orderId").asString());
        String toStatus = payload.path("toStatus").asString();
        if ("CANCELLED".equals(toStatus)) {
            return null;
        }
        TradeOrder order = orders.findById(orderId).orElseThrow(() ->
                new IllegalStateException("shipment.status_changed đến trước đơn " + orderId + ": thử lại sau"));

        OrderStatus status = order.getStatus();
        if (status == OrderStatus.APPROVED) {
            order.changeStatus(OrderStateMachine.startFulfilment(status));
            status = order.getStatus();
        }
        if (status == OrderStatus.IN_FULFILLMENT && isFinal(toStatus)) {
            order.changeStatus(OrderStateMachine.complete(status));
        } else if (status != OrderStatus.IN_FULFILLMENT && status != OrderStatus.COMPLETED) {
            log.warn("Bỏ qua shipment.status_changed ({}) vì đơn {} đang ở {}", toStatus, orderId, status);
        }
        return order;
    }

    private static boolean isFinal(String toStatus) {
        return "DELIVERED".equals(toStatus) || "CLOSED".equals(toStatus);
    }
}
