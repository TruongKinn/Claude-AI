package vn.xnk.common.messaging;

import java.util.function.BiFunction;
import org.apache.kafka.common.TopicPartition;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.BackOff;
import org.springframework.util.backoff.BackOffExecution;

/**
 * Thử lại 1s, 5s, 30s, 2 phút; hết lần thử thì chuyển sang {@code <topic>.<group>.dlt} (contracts/events.md mục 5).
 */
@Configuration(proxyBeanMethods = false)
public class KafkaConsumerConfig {

    static final long[] RETRY_DELAYS_MS = {1_000, 5_000, 30_000, 120_000};

    @Bean
    public DefaultErrorHandler xnkKafkaErrorHandler(KafkaTemplate<?, ?> template,
            @Value("${spring.kafka.consumer.group-id:xnk}") String group) {
        BiFunction<org.apache.kafka.clients.consumer.ConsumerRecord<?, ?>, Exception, TopicPartition> destination =
                (record, ex) -> new TopicPartition(record.topic() + "." + group + ".dlt", -1);
        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(template, destination);
        return new DefaultErrorHandler(recoverer, retryBackOff());
    }

    static BackOff retryBackOff() {
        return () -> new BackOffExecution() {
            private int attempt;

            @Override
            public long nextBackOff() {
                return attempt < RETRY_DELAYS_MS.length ? RETRY_DELAYS_MS[attempt++] : STOP;
            }
        };
    }
}
