package vn.xnk.common.outbox;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Chạy relay định kỳ; tắt bằng {@code xnk.outbox.relay.enabled=false} (ví dụ trong test). */
@Component
@ConditionalOnProperty(prefix = "xnk.outbox.relay", name = "enabled", havingValue = "true", matchIfMissing = true)
public class OutboxScheduler {

    private final OutboxRelay relay;
    private final OutboxSender sender;

    public OutboxScheduler(OutboxRelay relay, KafkaOutboxSender sender) {
        this.relay = relay;
        this.sender = sender;
    }

    @Scheduled(fixedDelayString = "${xnk.outbox.relay.poll-interval:PT0.2S}")
    public void relay() {
        relay.relayBatch(sender, 100);
    }
}
