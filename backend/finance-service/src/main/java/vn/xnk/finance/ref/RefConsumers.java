package vn.xnk.finance.ref;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.messaging.IdempotentEventHandler;

/**
 * Cập nhật bản sao tham chiếu từ master (events.md mục 4: partner.changed, tax_rate.changed). Idempotent qua
 * {@code processed_event}. groupId riêng để không tranh offset với consumer khác trên cùng topic.
 */
@Component
public class RefConsumers {

    public static final String CONSUMER = "finance.refs";
    public static final String MASTER_TOPIC = "xnk.master.v1";

    private final IdempotentEventHandler idempotent;
    private final ObjectMapper json;
    private final RefPartnerRepository partners;
    private final RefTaxRateRepository taxRates;

    public RefConsumers(IdempotentEventHandler idempotent, ObjectMapper json, RefPartnerRepository partners,
            RefTaxRateRepository taxRates) {
        this.idempotent = idempotent;
        this.json = json;
        this.partners = partners;
        this.taxRates = taxRates;
    }

    @KafkaListener(topics = MASTER_TOPIC, groupId = CONSUMER)
    @Transactional
    public void onMessage(String message) {
        JsonNode envelope = json.readTree(message);
        UUID eventId = UUID.fromString(envelope.path("eventId").asString());
        String eventType = envelope.path("eventType").asString();
        JsonNode payload = envelope.path("payload");
        idempotent.handle(CONSUMER, eventId, () -> apply(eventType, payload));
    }

    void apply(String eventType, JsonNode p) {
        switch (eventType) {
            case "partner.changed" -> upsertPartner(p);
            case "tax_rate.changed" -> upsertTaxRate(p);
            default -> {
                // Sự kiện khác không thuộc phạm vi tham chiếu của finance.
            }
        }
    }

    private void upsertPartner(JsonNode p) {
        UUID id = UUID.fromString(p.path("partnerId").asString());
        partners.findById(id).ifPresentOrElse(
                existing -> existing.apply(p.path("code").asString(), p.path("name").asString(),
                        p.path("status").asString()),
                () -> partners.save(new RefPartner(id, p.path("code").asString(), p.path("name").asString(),
                        p.path("status").asString())));
    }

    private void upsertTaxRate(JsonNode p) {
        UUID id = UUID.fromString(p.path("taxRateId").asString());
        LocalDate from = LocalDate.parse(p.path("effectiveFrom").asString());
        LocalDate to = p.hasNonNull("effectiveTo") ? LocalDate.parse(p.get("effectiveTo").asString()) : null;
        BigDecimal rate = new BigDecimal(p.path("rate").asString());
        taxRates.findById(id).ifPresentOrElse(
                existing -> existing.apply(p.path("hsCode").asString(), p.path("taxType").asString(), rate, from, to),
                () -> taxRates.save(new RefTaxRate(id, p.path("hsCode").asString(), p.path("taxType").asString(),
                        rate, from, to)));
    }
}
