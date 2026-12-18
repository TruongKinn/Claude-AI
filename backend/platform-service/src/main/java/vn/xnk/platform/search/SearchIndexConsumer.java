package vn.xnk.platform.search;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.messaging.IdempotentEventHandler;

/**
 * Cập nhật chỉ mục tìm kiếm từ đơn hàng, chứng từ và đối tác (contracts/events.md mục 4, FR-026).
 * Mỗi sự kiện ghi {@code search_document} và OpenSearch trong cùng một lần xử lý; lỗi OpenSearch làm sự kiện được
 * giao lại (không mất cập nhật). Dựng lại toàn bộ từ bảng này khi cần ({@link ReindexJob}).
 */
@Component
public class SearchIndexConsumer {

    static final String CONSUMER = "platform.search";

    private static final Set<String> BUSINESS_EVENTS = Set.of("order.created", "order.approved", "order.cancelled",
            "document.submitted", "document.approved", "document.rejected");

    private final ObjectMapper json;
    private final IdempotentEventHandler idempotent;
    private final SearchDocumentRepository documents;
    private final SearchIndexStateRepository states;
    private final SearchIndexer indexer;

    public SearchIndexConsumer(ObjectMapper json, IdempotentEventHandler idempotent, SearchDocumentRepository documents,
            SearchIndexStateRepository states, SearchIndexer indexer) {
        this.json = json;
        this.idempotent = idempotent;
        this.documents = documents;
        this.states = states;
        this.indexer = indexer;
    }

    @KafkaListener(topics = {"xnk.trade.v1", "xnk.logistics.v1"}, groupId = CONSUMER)
    public void onBusinessEvent(String message) {
        EventEnvelope envelope = json.readValue(message, EventEnvelope.class);
        if (BUSINESS_EVENTS.contains(envelope.eventType())) {
            idempotent.handle(CONSUMER, envelope.eventId(), () -> apply(envelope));
        }
    }

    @KafkaListener(topics = "xnk.master.v1", groupId = CONSUMER)
    public void onMasterEvent(String message) {
        EventEnvelope envelope = json.readValue(message, EventEnvelope.class);
        if ("partner.changed".equals(envelope.eventType())) {
            idempotent.handle(CONSUMER, envelope.eventId(), () -> apply(envelope));
        }
    }

    private void apply(EventEnvelope envelope) {
        JsonNode p = envelope.payload();
        Instant now = Instant.now();
        String type = envelope.eventType();
        switch (type) {
            case "order.created", "order.approved", "order.cancelled" -> {
                String no = text(p, "no");
                String status = switch (type) {
                    case "order.created" -> "CREATED";
                    case "order.approved" -> "APPROVED";
                    default -> "CANCELLED";
                };
                upsert(uuid(p, "orderId"), "order", now, no, no == null ? null : "Đơn hàng " + no, null, status,
                        uuid(p, "branchId"), uuid(p, "partnerId"), text(p, "currency"));
            }
            case "document.submitted", "document.approved", "document.rejected" -> {
                String no = text(p, "no");
                String status = switch (type) {
                    case "document.submitted" -> "SUBMITTED";
                    case "document.approved" -> "APPROVED";
                    default -> "REJECTED";
                };
                upsert(uuid(p, "documentId"), "document", now, no, no == null ? null : "Chứng từ " + no, null, status,
                        uuid(p, "branchId"), uuid(p, "partnerId"), null);
            }
            case "partner.changed" -> {
                UUID partnerId = uuid(p, "partnerId");
                upsert(partnerId, "partner", now, text(p, "code"), text(p, "name"), null, text(p, "status"),
                        null, partnerId, null);
            }
            default -> {
                // Không thuộc phạm vi chỉ mục.
            }
        }
    }

    private void upsert(UUID id, String docType, Instant now, String no, String title, String body, String status,
            UUID branchId, UUID partnerId, String currency) {
        SearchDocument doc = documents.findById(id).orElseGet(() -> new SearchDocument(id, docType, now));
        doc.merge(no, title, body, status, branchId, partnerId, currency, now);
        documents.save(doc);
        try {
            indexer.index(doc);
        } catch (IOException ex) {
            throw new UncheckedIOException("Không ghi được chỉ mục OpenSearch", ex);
        }
        SearchIndexState state = states.findById(IndexMappings.indexFor(docType))
                .orElseGet(() -> new SearchIndexState(IndexMappings.indexFor(docType)));
        state.touchEvent(now);
        states.save(state);
    }

    private static UUID uuid(JsonNode payload, String field) {
        String value = text(payload, field);
        return value == null ? null : UUID.fromString(value);
    }

    private static String text(JsonNode payload, String field) {
        JsonNode node = payload == null ? null : payload.get(field);
        return node == null || node.isNull() || node.asString().isBlank() ? null : node.asString();
    }
}
