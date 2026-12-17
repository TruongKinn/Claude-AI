package vn.xnk.common.outbox;

import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

/** Gửi Kafka và chờ xác nhận (acks=all, producer idempotent) trước khi relay đánh dấu đã gửi. */
@Component
public class KafkaOutboxSender implements OutboxSender {

    private static final long TIMEOUT_SECONDS = 10;

    private final KafkaTemplate<String, String> kafka;

    public KafkaOutboxSender(KafkaTemplate<String, String> kafka) {
        this.kafka = kafka;
    }

    @Override
    public void send(String topic, String key, String payload) {
        try {
            kafka.send(topic, key, payload).get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Gửi Kafka bị gián đoạn", ex);
        } catch (ExecutionException | TimeoutException ex) {
            throw new IllegalStateException("Gửi Kafka thất bại tới topic " + topic, ex);
        }
    }
}
