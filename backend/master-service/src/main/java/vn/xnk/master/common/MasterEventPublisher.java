package vn.xnk.master.common;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.outbox.OutboxWriter;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.util.Ids;

/**
 * Phát sự kiện nghiệp vụ của master qua outbox (contracts/events.md mục 2). Gọi trong transaction nghiệp vụ
 * (OutboxWriter yêu cầu MANDATORY), nên sự kiện và dữ liệu cùng commit hoặc cùng rollback (R10).
 */
@Component
public class MasterEventPublisher {

    public static final String TOPIC = "xnk.master.v1";
    public static final int SCHEMA_VERSION = 1;

    private final OutboxWriter outbox;
    private final ObjectMapper json;
    private final AccessContextResolver resolver;

    public MasterEventPublisher(OutboxWriter outbox, ObjectMapper json, AccessContextResolver resolver) {
        this.outbox = outbox;
        this.json = json;
        this.resolver = resolver;
    }

    public void publish(String eventType, String aggregateType, UUID aggregateId, Map<String, Object> payload) {
        EventEnvelope envelope = new EventEnvelope(
                Ids.newUuidV7(),
                eventType,
                SCHEMA_VERSION,
                Instant.now(),
                aggregateType,
                aggregateId,
                MDC.get("traceId"),
                actor(),
                json.valueToTree(payload));
        outbox.write(TOPIC, envelope);
    }

    private EventEnvelope.Actor actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken) {
            return EventEnvelope.Actor.user(resolver.current().userId(), null, null);
        }
        return EventEnvelope.Actor.system("master-service");
    }
}
