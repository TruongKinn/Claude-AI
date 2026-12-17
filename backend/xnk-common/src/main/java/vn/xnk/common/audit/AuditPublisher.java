package vn.xnk.common.audit;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.outbox.OutboxWriter;
import vn.xnk.common.util.Ids;

/** Phát {@code audit.entry} qua outbox trong cùng transaction nghiệp vụ (R11, FR-030, FR-031). */
@Component
public class AuditPublisher {

    public static final String TOPIC = "xnk.audit.v1";
    public static final String EVENT_TYPE = "audit.entry";

    public enum Kind {
        CHANGE,
        ACCESS
    }

    private final OutboxWriter outbox;
    private final ObjectMapper json;

    public AuditPublisher(OutboxWriter outbox, ObjectMapper json) {
        this.outbox = outbox;
        this.json = json;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void publish(Kind kind, String action, String entityType, UUID entityId, UUID branchId, UUID partnerId,
            EventEnvelope.Actor actor, Map<String, Object> before, Map<String, Object> after) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("kind", kind.name());
        payload.put("action", action);
        payload.put("entityType", entityType);
        payload.put("entityId", entityId.toString());
        payload.put("branchId", branchId == null ? null : branchId.toString());
        payload.put("partnerId", partnerId == null ? null : partnerId.toString());
        payload.put("before", SensitiveDataMasker.maskFields(before));
        payload.put("after", SensitiveDataMasker.maskFields(after));
        EventEnvelope envelope = new EventEnvelope(
                Ids.newUuidV7(),
                EVENT_TYPE,
                1,
                Instant.now(),
                "AuditEntry",
                entityId,
                MDC.get("traceId"),
                actor,
                json.valueToTree(payload));
        outbox.write(TOPIC, envelope);
    }
}
