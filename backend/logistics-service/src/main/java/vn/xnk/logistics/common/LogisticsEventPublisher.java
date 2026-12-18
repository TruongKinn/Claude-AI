package vn.xnk.logistics.common;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.outbox.OutboxWriter;
import vn.xnk.common.util.Ids;

/** Phát sự kiện của logistics qua outbox (contracts/events.md mục 2). Gọi trong transaction nghiệp vụ. */
@Component
public class LogisticsEventPublisher {

    public static final String TOPIC = "xnk.logistics.v1";
    public static final int SCHEMA_VERSION = 1;

    private final OutboxWriter outbox;
    private final ObjectMapper json;

    public LogisticsEventPublisher(OutboxWriter outbox, ObjectMapper json) {
        this.outbox = outbox;
        this.json = json;
    }

    public void publish(String eventType, String aggregateType, UUID aggregateId, EventEnvelope.Actor actor,
            Map<String, Object> payload) {
        EventEnvelope envelope = new EventEnvelope(
                Ids.newUuidV7(),
                eventType,
                SCHEMA_VERSION,
                Instant.now(),
                aggregateType,
                aggregateId,
                MDC.get("traceId"),
                actor,
                json.valueToTree(payload));
        outbox.write(TOPIC, envelope);
    }
}
