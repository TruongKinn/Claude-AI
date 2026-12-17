package vn.xnk.common.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;

/** Nghe {@code user.scope_changed} trên {@code xnk.master.v1} và xóa đệm AccessContext (R7). */
@Component
public class AccessContextInvalidationConsumer {

    public static final String TOPIC = "xnk.master.v1";
    public static final String EVENT_TYPE = "user.scope_changed";

    private final AccessContextCache cache;
    private final ObjectMapper json;

    public AccessContextInvalidationConsumer(AccessContextCache cache, ObjectMapper json) {
        this.cache = cache;
        this.json = json;
    }

    @KafkaListener(topics = TOPIC, groupId = "${spring.kafka.consumer.group-id:xnk}-access-context",
            autoStartup = "${xnk.access-context.listener.enabled:true}")
    public void onMessage(String message) {
        handle(message);
    }

    /** Tách khỏi listener để kiểm thử không cần Kafka. */
    public void handle(String message) {
        EventEnvelope envelope = json.readValue(message, EventEnvelope.class);
        if (EVENT_TYPE.equals(envelope.eventType())) {
            String sub = envelope.payload().path("keycloakSub").asString();
            if (!sub.isBlank()) {
                cache.evict(sub);
            }
        }
    }
}
