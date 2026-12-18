package vn.xnk.trade.ref;

import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.messaging.IdempotentEventHandler;

/**
 * Tiêu thụ {@code partner.changed}, {@code branch.changed}, {@code product.changed} từ topic của master và cập nhật
 * bản sao tham chiếu (contracts/events.md mục 4, group {@code trade.refs}). Idempotent theo eventId.
 */
@Component
public class RefConsumers {

    public static final String GROUP = "trade.refs";
    public static final String MASTER_TOPIC = "xnk.master.v1";

    private final IdempotentEventHandler idempotent;
    private final RefPartnerRepository partners;
    private final RefBranchRepository branches;
    private final RefProductRepository products;
    private final ObjectMapper json;

    public RefConsumers(IdempotentEventHandler idempotent, RefPartnerRepository partners,
            RefBranchRepository branches, RefProductRepository products, ObjectMapper json) {
        this.idempotent = idempotent;
        this.partners = partners;
        this.branches = branches;
        this.products = products;
        this.json = json;
    }

    @KafkaListener(topics = MASTER_TOPIC, groupId = GROUP)
    public void onMasterEvent(String message) {
        JsonNode envelope = json.readTree(message);
        String eventType = envelope.path("eventType").asString();
        UUID eventId = UUID.fromString(envelope.path("eventId").asString());
        JsonNode payload = envelope.path("payload");
        switch (eventType) {
            case "partner.changed" -> idempotent.handle(GROUP, eventId, () -> partners.save(new RefPartner(
                    uuid(payload, "partnerId"), payload.path("code").asString(), payload.path("name").asString(),
                    payload.path("status").asString())));
            case "branch.changed" -> idempotent.handle(GROUP, eventId, () -> branches.save(new RefBranch(
                    uuid(payload, "branchId"), payload.path("code").asString(), payload.path("name").asString(),
                    payload.path("status").asString())));
            case "product.changed" -> idempotent.handle(GROUP, eventId, () -> products.save(new RefProduct(
                    uuid(payload, "productId"), payload.path("sku").asString(), payload.path("name").asString(),
                    null, payload.path("hsCode").asString(), payload.path("status").asString())));
            default -> {
                // Sự kiện khác của master không dùng trong trade.
            }
        }
    }

    private static UUID uuid(JsonNode payload, String field) {
        return UUID.fromString(payload.path(field).asString());
    }
}
