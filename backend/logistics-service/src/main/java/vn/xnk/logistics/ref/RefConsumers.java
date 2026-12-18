package vn.xnk.logistics.ref;

import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.messaging.IdempotentEventHandler;

/**
 * Cập nhật bản sao tham chiếu từ sự kiện (events.md, mục {@code logistics.orders} và tham chiếu). Idempotent qua
 * {@code processed_event}. Sự kiện đến trước bản sao (ví dụ hủy đơn chưa có đơn) ném lỗi để Kafka thử lại,
 * không bỏ qua.
 */
@Component
public class RefConsumers {

    static final String CONSUMER = "logistics.refs";
    static final String TRADE_TOPIC = "xnk.trade.v1";
    static final String MASTER_TOPIC = "xnk.master.v1";

    private static final Logger log = LoggerFactory.getLogger(RefConsumers.class);

    private final IdempotentEventHandler idempotent;
    private final ObjectMapper json;
    private final RefOrderRepository orders;
    private final RefPartnerRepository partners;
    private final RefBranchRepository branches;
    private final RefProductRepository products;

    public RefConsumers(IdempotentEventHandler idempotent, ObjectMapper json, RefOrderRepository orders,
            RefPartnerRepository partners, RefBranchRepository branches, RefProductRepository products) {
        this.idempotent = idempotent;
        this.json = json;
        this.orders = orders;
        this.partners = partners;
        this.branches = branches;
        this.products = products;
    }

    @KafkaListener(topics = TRADE_TOPIC)
    public void onTradeEvent(String message) {
        handle(message);
    }

    @KafkaListener(topics = MASTER_TOPIC)
    public void onMasterEvent(String message) {
        handle(message);
    }

    @Transactional
    public void handle(String message) {
        JsonNode envelope = json.readTree(message);
        UUID eventId = UUID.fromString(envelope.path("eventId").asString());
        String eventType = envelope.path("eventType").asString();
        JsonNode payload = envelope.path("payload");
        idempotent.handle(CONSUMER, eventId, () -> apply(eventType, payload));
    }

    void apply(String eventType, JsonNode p) {
        switch (eventType) {
            case "order.approved" -> upsertOrder(p);
            case "order.cancelled" -> cancelOrder(p);
            case "partner.changed" -> upsertPartner(p);
            case "branch.changed" -> upsertBranch(p);
            case "product.changed" -> upsertProduct(p);
            default -> log.debug("Bỏ qua sự kiện {} ở logistics-service", eventType);
        }
    }

    private void upsertOrder(JsonNode p) {
        UUID id = uuid(p, "orderId");
        orders.findById(id).ifPresentOrElse(
                existing -> { /* đã có bản sao; order.approved không đổi dữ liệu tham chiếu */ },
                () -> orders.save(new RefOrder(id, p.path("no").asString(), uuid(p, "partnerId"),
                        uuid(p, "branchId"), p.path("currency").asString(), p.path("direction").asString(),
                        "APPROVED")));
    }

    private void cancelOrder(JsonNode p) {
        RefOrder order = orders.findById(uuid(p, "orderId")).orElseThrow(() ->
                new IllegalStateException("order.cancelled đến trước order.approved: thử lại sau"));
        order.cancel();
    }

    private void upsertPartner(JsonNode p) {
        UUID id = uuid(p, "partnerId");
        partners.findById(id).ifPresentOrElse(
                existing -> existing.apply(p.path("code").asString(), p.path("name").asString(),
                        p.path("status").asString()),
                () -> partners.save(new RefPartner(id, p.path("code").asString(), p.path("name").asString(),
                        p.path("status").asString())));
    }

    private void upsertBranch(JsonNode p) {
        UUID id = uuid(p, "branchId");
        branches.findById(id).ifPresentOrElse(
                existing -> existing.apply(p.path("code").asString(), p.path("name").asString(),
                        p.path("timezone").asString(), p.path("status").asString()),
                () -> branches.save(new RefBranch(id, p.path("code").asString(), p.path("name").asString(),
                        p.path("timezone").asString(), p.path("status").asString())));
    }

    private void upsertProduct(JsonNode p) {
        UUID id = uuid(p, "productId");
        products.findById(id).ifPresentOrElse(
                existing -> existing.apply(p.path("sku").asString(), p.path("name").asString(),
                        text(p, "hsCode"), p.path("status").asString()),
                () -> products.save(new RefProduct(id, p.path("sku").asString(), p.path("name").asString(),
                        text(p, "hsCode"), p.path("status").asString())));
    }

    private static String text(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.get(field).asString() : null;
    }

    private static UUID uuid(JsonNode node, String field) {
        return UUID.fromString(node.path(field).asString());
    }
}
