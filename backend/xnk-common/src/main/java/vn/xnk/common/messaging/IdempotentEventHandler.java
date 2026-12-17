package vn.xnk.common.messaging;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Consumer idempotent (contracts/events.md mục 5): ghi {@code processed_event} trong cùng transaction
 * với tác động của sự kiện. Sự kiện đã xử lý thì bỏ qua.
 */
@Component
public class IdempotentEventHandler {

    private final JdbcTemplate jdbc;

    public IdempotentEventHandler(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** @return {@code true} nếu lần này được xử lý, {@code false} nếu đã xử lý trước đó */
    @Transactional
    public boolean handle(String consumer, UUID eventId, Runnable action) {
        int inserted = jdbc.update(
                "INSERT INTO processed_event (consumer, event_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
                consumer, eventId);
        if (inserted == 0) {
            return false;
        }
        action.run();
        return true;
    }
}
