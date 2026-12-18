package vn.xnk.platform.audit;

import java.util.Map;
import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.audit.SensitiveDataMasker;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.messaging.IdempotentEventHandler;
import vn.xnk.common.util.Ids;

/**
 * Ghi {@code audit.entry} từ {@code xnk.audit.v1} vào {@code platform.audit_log} (FR-030, FR-031, FR-032).
 * Idempotent theo {@code eventId} (events.md mục 5): sự kiện giao lặp không tạo bản ghi thứ hai.
 * Giá trị nhạy cảm được che lại tại đây, kể cả khi bên phát quên che.
 */
@Component
public class AuditConsumer {

    static final String CONSUMER = "platform.audit";

    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {
    };

    private final ObjectMapper json;
    private final AuditLogRepository repository;
    private final IdempotentEventHandler idempotent;

    public AuditConsumer(ObjectMapper json, AuditLogRepository repository, IdempotentEventHandler idempotent) {
        this.json = json;
        this.repository = repository;
        this.idempotent = idempotent;
    }

    @KafkaListener(topics = AuditPublisher.TOPIC, groupId = CONSUMER)
    public void onMessage(String message) {
        EventEnvelope envelope = json.readValue(message, EventEnvelope.class);
        if (!AuditPublisher.EVENT_TYPE.equals(envelope.eventType())) {
            return;
        }
        idempotent.handle(CONSUMER, envelope.eventId(), () -> repository.save(toEntry(envelope)));
    }

    AuditLogEntry toEntry(EventEnvelope envelope) {
        JsonNode payload = envelope.payload();
        EventEnvelope.Actor actor = envelope.actor();
        return new AuditLogEntry(
                Ids.newUuidV7(),
                envelope.occurredAt(),
                AuditPublisher.Kind.valueOf(payload.path("kind").asString()),
                actor == null ? null : actor.userId(),
                actor == null ? null : actor.system(),
                uuidOrNull(textOrNull(payload, "branchId")),
                uuidOrNull(textOrNull(payload, "partnerId")),
                payload.path("action").asString(),
                payload.path("entityType").asString(),
                payload.path("entityId").asString(),
                masked(payload.get("before")),
                masked(payload.get("after")),
                envelope.traceId(),
                envelope.eventId());
    }

    private Map<String, Object> masked(JsonNode node) {
        if (node == null || !node.isObject()) {
            return null;
        }
        return SensitiveDataMasker.maskFields(json.convertValue(node, MAP_TYPE));
    }

    private static String textOrNull(JsonNode payload, String field) {
        JsonNode node = payload.get(field);
        return node == null || node.isNull() ? null : node.asString();
    }

    private static UUID uuidOrNull(String value) {
        return value == null || value.isBlank() ? null : UUID.fromString(value);
    }
}
