package vn.xnk.platform.workflow;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.messaging.IdempotentEventHandler;

/** Nuôi quy trình bằng sự kiện đơn hàng và lô hàng. Tắt bằng {@code xnk.workflow.enabled=false} (mặc định). */
@Component
@ConditionalOnProperty(name = "xnk.workflow.enabled", havingValue = "true")
public class WorkflowConsumer {

    static final String CONSUMER = "platform.workflow";

    private final ObjectMapper json;
    private final IdempotentEventHandler idempotent;
    private final WorkflowService workflows;

    public WorkflowConsumer(ObjectMapper json, IdempotentEventHandler idempotent, WorkflowService workflows) {
        this.json = json;
        this.idempotent = idempotent;
        this.workflows = workflows;
    }

    @KafkaListener(topics = {"xnk.trade.v1", "xnk.logistics.v1"}, groupId = CONSUMER)
    public void onBusinessEvent(String message) {
        EventEnvelope envelope = json.readValue(message, EventEnvelope.class);
        String type = envelope.eventType();
        JsonNode p = envelope.payload();
        if (p == null || !p.hasNonNull("orderId") || !(type.equals("order.created") || type.equals("order.approved")
                || type.equals("order.cancelled") || type.equals("shipment.status_changed"))) {
            return;
        }
        UUID orderId = UUID.fromString(p.get("orderId").asString());
        idempotent.handle(CONSUMER, envelope.eventId(), () -> {
            switch (type) {
                case "order.created" -> workflows.createForOrder(orderId, text(p, "no"),
                        UUID.fromString(text(p, "partnerId")), UUID.fromString(text(p, "branchId")),
                        text(p, "direction"), envelope.occurredAt());
                case "order.cancelled" -> workflows.cancelForOrder(orderId, text(p, "reason"));
                default -> workflows.onOrderEvent(orderId, type, flatten(p));
            }
        });
    }

    private static String text(JsonNode p, String field) {
        return p.hasNonNull(field) ? p.get(field).asString() : null;
    }

    private static Map<String, String> flatten(JsonNode payload) {
        Map<String, String> vars = new HashMap<>();
        payload.properties().forEach(e -> {
            if (e.getValue().isValueNode() && !e.getValue().isNull()) {
                vars.put(e.getKey(), e.getValue().asString());
            }
        });
        return vars;
    }
}
