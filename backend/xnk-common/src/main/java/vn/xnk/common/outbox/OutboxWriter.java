package vn.xnk.common.outbox;

import java.time.Instant;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;

/**
 * Ghi sự kiện vào outbox. Bắt buộc gọi trong transaction nghiệp vụ ({@code MANDATORY}),
 * để sự kiện và thay đổi dữ liệu cùng commit hoặc cùng rollback (R10).
 */
@Component
public class OutboxWriter {

    private final OutboxRepository repository;
    private final ObjectMapper json;

    public OutboxWriter(OutboxRepository repository, ObjectMapper json) {
        this.repository = repository;
        this.json = json;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void write(String topic, EventEnvelope envelope) {
        repository.save(new OutboxEvent(
                envelope.eventId(),
                topic,
                envelope.aggregateId().toString(),
                envelope.eventType(),
                json.writeValueAsString(envelope),
                Instant.now()));
    }
}
