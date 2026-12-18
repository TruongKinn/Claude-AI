package vn.xnk.trade.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.networknt.schema.Schema;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import java.io.InputStream;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.UUID;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.outbox.KafkaOutboxSender;
import vn.xnk.common.outbox.OutboxRelay;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.trade.support.TradeIntegrationTest;

/**
 * Transactional outbox (R10, contracts/events.md): đơn được duyệt tạo {@code order.approved} trong cùng transaction;
 * relay đẩy lên {@code xnk.trade.v1} với khóa là orderId, và payload khớp JSON Schema của sự kiện.
 */
class OrderEventsIT extends TradeIntegrationTest {

    private static final String TOPIC = "xnk.trade.v1";

    @Autowired
    private OutboxRelay relay;

    @Autowired
    private KafkaOutboxSender kafka;

    @Test
    void approvedOrderIsPublishedToKafkaWithSchemaValidPayload() throws Exception {
        UUID branch = insertBranch();
        UUID partner = insertPartner();
        UUID product = insertProduct();
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        String clerk = register(internalContext("NV_KINH_DOANH", Set.of(branch), Set.of("USD"), Map.of()));
        String director = register(internalContext("GIAM_DOC_XNK", Set.of(branch), Set.of("USD"), Map.of()));

        String orderId = JSON.readTree(create(clerk, orderBody(contract, product)).getResponse().getContentAsString())
                .path("id").asString();
        transition(clerk, orderId, "submit", null);
        transition(director, orderId, "approve", null);

        assertThat(count("SELECT count(*) FROM outbox_event WHERE event_type = 'order.approved' AND key = ?",
                orderId)).isEqualTo(1);

        relay.relayBatch(kafka, 100);

        ConsumerRecord<String, String> record = readRecord(orderId, "order.approved");
        assertThat(record.key()).isEqualTo(orderId);
        assertThat(validate("order.approved", record.value())).isEmpty();

        JsonNode payload = JSON.readTree(record.value()).path("payload");
        assertThat(payload.path("orderId").asString()).isEqualTo(orderId);
        assertThat(payload.path("currency").asString()).isEqualTo("USD");
        assertThat(payload.path("totalAmount").asString()).isEqualTo("20.00");
        assertThat(payload.path("lines").get(0).path("productId").asString()).isEqualTo(product.toString());
        assertThat(payload.path("lines").get(0).path("lineTotal").asString()).isEqualTo("20.00");
    }

    private MvcResult create(String token, String body) throws Exception {
        return mvc.perform(post(API + "/orders")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andReturn();
    }

    private void transition(String token, String orderId, String action, String body) throws Exception {
        String version = "\"" + versionOf("trade_order", UUID.fromString(orderId)) + "\"";
        var req = post(API + "/orders/" + orderId + "/" + action)
                .header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .header("If-Match", version)
                .contentType(MediaType.APPLICATION_JSON);
        if (body != null) {
            req.content(body);
        }
        int status = mvc.perform(req).andReturn().getResponse().getStatus();
        assertThat(status).as("hành động %s", action).isEqualTo(200);
    }

    private ConsumerRecord<String, String> readRecord(String orderId, String eventType) throws Exception {
        Properties props = new Properties();
        props.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, InfraContainers.kafka().getBootstrapServers());
        props.put(ConsumerConfig.GROUP_ID_CONFIG, "trade-events-it-" + UUID.randomUUID());
        props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        try (KafkaConsumer<String, String> consumer =
                new KafkaConsumer<>(props, new StringDeserializer(), new StringDeserializer())) {
            consumer.subscribe(List.of(TOPIC));
            long deadline = System.currentTimeMillis() + Duration.ofSeconds(60).toMillis();
            while (System.currentTimeMillis() < deadline) {
                for (ConsumerRecord<String, String> r : consumer.poll(Duration.ofMillis(500))) {
                    if (orderId.equals(r.key()) && eventType.equals(JSON.readTree(r.value()).path("eventType").asString())) {
                        return r;
                    }
                }
            }
        }
        throw new AssertionError("Không nhận được " + eventType + " của đơn " + orderId + " trên " + TOPIC);
    }

    private static List<?> validate(String eventType, String json) throws Exception {
        SchemaRegistry registry = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);
        try (InputStream in = OrderEventsIT.class.getResourceAsStream("/events/" + eventType + ".v1.json")) {
            Schema schema = registry.getSchema(JSON.readTree(in));
            return schema.validate(JSON.readTree(json));
        }
    }
}
