package vn.xnk.common.outbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.UUID;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestApplication;
import vn.xnk.common.util.Ids;

/** Transactional outbox (R10): cùng transaction, đúng thứ tự theo aggregateId, không mất sự kiện khi dừng giữa chừng. */
@SpringBootTest(classes = TestApplication.class, properties = {
        "xnk.outbox.relay.enabled=false",
        "xnk.access-context.listener.enabled=false"})
class OutboxRelayIT {

    private static final String TOPIC = "xnk.trade.v1";
    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired
    private OutboxWriter writer;

    @Autowired
    private OutboxRelay relay;

    @Autowired
    private TransactionTemplate tx;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private OutboxSender kafkaSender;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        InfraContainers.registerPostgresAndRedis(registry);
        InfraContainers.registerKafka(registry);
    }

    @BeforeEach
    void cleanOutbox() {
        jdbc.update("DELETE FROM outbox_event");
    }

    @Test
    void eventIsNotStoredWhenBusinessTransactionRollsBack() {
        UUID aggregate = Ids.newUuidV7();
        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
            writer.write(TOPIC, envelope("order.created", aggregate, 1));
            throw new IllegalStateException("nghiệp vụ thất bại");
        })).isInstanceOf(IllegalStateException.class);

        assertThat(count("SELECT count(*) FROM outbox_event")).isZero();
    }

    @Test
    void writerRequiresAnExistingBusinessTransaction() {
        UUID aggregate = Ids.newUuidV7();
        assertThatThrownBy(() -> writer.write(TOPIC, envelope("order.created", aggregate, 1)))
                .isInstanceOf(IllegalTransactionStateException.class);
    }

    @Test
    void relayKeepsOrderWithinAggregate() {
        UUID a = Ids.newUuidV7();
        UUID b = Ids.newUuidV7();
        tx.executeWithoutResult(status -> {
            writer.write(TOPIC, envelope("order.created", a, 1));
            writer.write(TOPIC, envelope("order.created", b, 1));
            writer.write(TOPIC, envelope("order.approved", a, 2));
            writer.write(TOPIC, envelope("order.cancelled", a, 3));
        });

        RecordingSender sender = new RecordingSender();
        int published = relay.relayBatch(sender, 100);

        assertThat(published).isEqualTo(4);
        assertThat(sender.seqsFor(a)).containsExactly(1, 2, 3);
        assertThat(count("SELECT count(*) FROM outbox_event WHERE published_at IS NULL")).isZero();
    }

    @Test
    void relayStoppedMidwayLosesNothingAndResumes() {
        UUID a = Ids.newUuidV7();
        tx.executeWithoutResult(status -> {
            writer.write(TOPIC, envelope("order.created", a, 1));
            writer.write(TOPIC, envelope("order.approved", a, 2));
            writer.write(TOPIC, envelope("order.cancelled", a, 3));
        });

        // Gửi thành công sự kiện đầu, sự kiện thứ hai lỗi: relay dừng.
        FailingAfterSender failing = new FailingAfterSender(1);
        int first = relay.relayBatch(failing, 100);
        assertThat(first).isEqualTo(1);
        assertThat(count("SELECT count(*) FROM outbox_event WHERE published_at IS NULL")).isEqualTo(2);

        // Lần chạy sau tiếp tục đúng thứ tự, không mất và không gửi lại sự kiện đã xác nhận.
        RecordingSender resumed = new RecordingSender();
        relay.relayBatch(resumed, 100);
        assertThat(resumed.seqsFor(a)).containsExactly(2, 3);
        assertThat(count("SELECT count(*) FROM outbox_event WHERE published_at IS NULL")).isZero();
    }

    @Test
    void kafkaSenderDeliversPayloadWithAggregateIdAsKey() throws Exception {
        String topic = "xnk.outbox-it." + Ids.newUuidV7();
        UUID aggregate = Ids.newUuidV7();
        EventEnvelope event = envelope("order.created", aggregate, 7);
        tx.executeWithoutResult(status -> writer.write(topic, event));

        relay.relayBatch(kafkaSender, 100);

        ConsumerRecord<String, String> record = readOne(topic);
        assertThat(record.key()).isEqualTo(aggregate.toString());
        JsonNode body = JSON.readTree(record.value());
        assertThat(body.path("eventId").asString()).isEqualTo(event.eventId().toString());
        assertThat(body.path("payload").path("seq").asInt()).isEqualTo(7);
    }

    private ConsumerRecord<String, String> readOne(String topic) {
        Properties props = new Properties();
        props.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, InfraContainers.kafka().getBootstrapServers());
        props.put(ConsumerConfig.GROUP_ID_CONFIG, "outbox-it-" + UUID.randomUUID());
        props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        try (KafkaConsumer<String, String> consumer =
                new KafkaConsumer<>(props, new StringDeserializer(), new StringDeserializer())) {
            consumer.subscribe(List.of(topic));
            long deadline = System.currentTimeMillis() + Duration.ofSeconds(60).toMillis();
            while (System.currentTimeMillis() < deadline) {
                for (ConsumerRecord<String, String> r : consumer.poll(Duration.ofMillis(500))) {
                    return r;
                }
            }
        }
        throw new AssertionError("Không nhận được sự kiện trên topic " + topic);
    }

    private EventEnvelope envelope(String type, UUID aggregateId, int seq) {
        JsonNode payload = JSON.createObjectNode().put("seq", seq);
        return new EventEnvelope(Ids.newUuidV7(), type, 1, Instant.now(), "Order", aggregateId, null,
                EventEnvelope.Actor.system("outbox-it"), payload);
    }

    private long count(String sql) {
        Long n = jdbc.queryForObject(sql, Long.class);
        return n == null ? 0 : n;
    }

    /** Ghi nhận thứ tự gửi, theo aggregateId trong khóa. */
    static class RecordingSender implements OutboxSender {

        final List<String> sent = new ArrayList<>();

        @Override
        public void send(String topic, String key, String payload) {
            sent.add(key + "|" + seqOf(payload));
        }

        List<Integer> seqsFor(UUID aggregate) {
            return sent.stream().filter(s -> s.startsWith(aggregate + "|"))
                    .map(s -> Integer.parseInt(s.substring(s.indexOf('|') + 1))).toList();
        }

        static int seqOf(String payload) {
            try {
                return JSON.readTree(payload).path("payload").path("seq").asInt();
            } catch (RuntimeException ex) {
                throw new IllegalStateException(ex);
            }
        }
    }

    /** Gửi thành công {@code okCount} sự kiện đầu rồi lỗi ở sự kiện kế tiếp. */
    static class FailingAfterSender implements OutboxSender {

        private final RecordingSender delegate = new RecordingSender();
        private final int okCount;
        private int calls;

        FailingAfterSender(int okCount) {
            this.okCount = okCount;
        }

        @Override
        public void send(String topic, String key, String payload) {
            if (calls++ >= okCount) {
                throw new IllegalStateException("Kafka tạm không khả dụng");
            }
            delegate.send(topic, key, payload);
        }
    }
}
