package vn.xnk.common.outbox;

import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Đẩy các dòng outbox chưa gửi theo thứ tự ghi. Dừng ở lỗi đầu tiên để không gửi vượt thứ tự;
 * các dòng đã xác nhận vẫn được commit, dòng còn lại gửi ở lần chạy sau (ít nhất một lần).
 */
@Component
public class OutboxRelay {

    private static final Logger log = LoggerFactory.getLogger(OutboxRelay.class);

    private final OutboxRepository repository;
    private final JdbcTemplate jdbc;

    public OutboxRelay(OutboxRepository repository, JdbcTemplate jdbc) {
        this.repository = repository;
        this.jdbc = jdbc;
    }

    /** @return số sự kiện đã được xác nhận trong lần chạy này */
    @Transactional
    public int relayBatch(OutboxSender sender, int batchSize) {
        // Một relay tại một thời điểm trên toàn cluster để giữ thứ tự giữa các instance.
        jdbc.queryForList("SELECT pg_advisory_xact_lock(hashtext('xnk-outbox-relay'))");
        List<OutboxEvent> batch = repository.lockNextBatch(batchSize);
        int published = 0;
        for (OutboxEvent event : batch) {
            try {
                sender.send(event.getTopic(), event.getKey(), event.getPayload());
            } catch (RuntimeException ex) {
                log.warn("Relay dừng tại sự kiện id={} topic={}: {}", event.getId(), event.getTopic(), ex.getMessage());
                break;
            }
            event.markPublished(Instant.now());
            published++;
        }
        return published;
    }
}
