package vn.xnk.common.event;

import static org.assertj.core.api.Assertions.assertThat;

import com.networknt.schema.Schema;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import java.io.InputStream;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Hợp đồng sự kiện (contracts/events.md mục 6): mỗi eventType có JSON Schema khớp phong bì chung. */
class EventSchemaTest {

    private static final List<String> EVENT_TYPES = List.of(
            "user.scope_changed", "partner.changed", "branch.changed", "product.changed", "tax_rate.changed",
            "contract.approved", "order.created", "order.approved", "order.cancelled",
            "document.submitted", "document.approved", "document.rejected", "shipment.status_changed",
            "payment.received", "exchange_rate.updated", "audit.entry", "order.partner_responded",
            "lc.deadline_approaching", "account_item.due_soon", "account_item.due_today", "account_item.overdue",
            "shipment.document_missing", "shipment.overdue_documents", "shipment.free_time_expiring",
            "shipment.free_time_exceeded");

    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void everyEventTypeHasASchemaFile() {
        assertThat(EVENT_TYPES).hasSize(25);
        for (String type : EVENT_TYPES) {
            assertThat(EventSchemaTest.class.getResource("/events/" + type + ".v1.json"))
                    .as("schema của %s", type).isNotNull();
        }
    }

    @Test
    void schemaConstsMatchTheirFileNames() throws Exception {
        for (String type : EVENT_TYPES) {
            JsonNode schema = read(type);
            assertThat(schema.path("properties").path("eventType").path("const").asString()).isEqualTo(type);
        }
    }

    @Test
    void validEnvelopePasses() throws Exception {
        String json = """
                {"eventId":"0194c5e0-6f6a-7c3a-8a10-2f6f0e4d9b11","eventType":"user.scope_changed",
                 "schemaVersion":1,"occurredAt":"2026-12-17T08:30:00Z","aggregateType":"User",
                 "aggregateId":"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33","traceId":null,
                 "actor":{"userId":null,"branchId":null,"partnerId":null,"system":"scope-sync"},
                 "payload":{"userId":"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33","keycloakSub":"abc-123"}}
                """;
        assertThat(validate("user.scope_changed", json)).isEmpty();
    }

    @Test
    void payloadWithBankAccountIsRejected() throws Exception {
        String json = """
                {"eventId":"0194c5e0-6f6a-7c3a-8a10-2f6f0e4d9b11","eventType":"partner.changed",
                 "schemaVersion":1,"occurredAt":"2026-12-17T08:30:00Z","aggregateType":"Partner",
                 "aggregateId":"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33",
                 "actor":{"userId":null,"branchId":null,"partnerId":null,"system":"job"},
                 "payload":{"partnerId":"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33","code":"P1","name":"A",
                            "status":"ACTIVE","bankAccount":"123456789"}}
                """;
        assertThat(validate("partner.changed", json)).isNotEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"order.approved", "payment.received"})
    void amountMustBeDecimalString(String type) throws Exception {
        String payload = "order.approved".equals(type)
                ? "{\"orderId\":\"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33\",\"no\":\"O-1\",\"partnerId\":\"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33\","
                  + "\"branchId\":\"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33\",\"currency\":\"USD\",\"direction\":\"EXPORT\","
                  + "\"totalAmount\":1250.5,\"orderDate\":\"2026-12-17\",\"lines\":[]}"
                : "{\"paymentId\":\"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33\",\"partnerId\":\"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33\","
                  + "\"branchId\":\"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33\",\"direction\":\"INCOMING\",\"currency\":\"USD\","
                  + "\"amount\":100.00,\"paidAt\":\"2026-12-17T08:30:00Z\"}";
        String json = "{\"eventId\":\"0194c5e0-6f6a-7c3a-8a10-2f6f0e4d9b11\",\"eventType\":\"" + type + "\","
                + "\"schemaVersion\":1,\"occurredAt\":\"2026-12-17T08:30:00Z\",\"aggregateType\":\""
                + ("order.approved".equals(type) ? "Order" : "Payment") + "\","
                + "\"aggregateId\":\"0194c5df-1b2c-7d4e-9f00-aa11bb22cc33\","
                + "\"actor\":{\"userId\":null,\"branchId\":null,\"partnerId\":null,\"system\":\"job\"},"
                + "\"payload\":" + payload + "}";
        // Số thực (1250.5) không được dùng cho tiền: phải là chuỗi thập phân.
        assertThat(validate(type, json)).isNotEmpty();
    }

    private static List<com.networknt.schema.Error> validate(String type, String json) throws Exception {
        SchemaRegistry registry = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);
        Schema schema = registry.getSchema(read(type));
        return schema.validate(JSON.readTree(json));
    }

    private static JsonNode read(String type) throws Exception {
        try (InputStream in = EventSchemaTest.class.getResourceAsStream("/events/" + type + ".v1.json")) {
            return JSON.readTree(in);
        }
    }
}
