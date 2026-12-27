package vn.xnk.platform.notification;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.messaging.IdempotentEventHandler;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextClient;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.notification.Notification.EmailStatus;
import vn.xnk.platform.notification.RecipientDirectory.Recipient;
import vn.xnk.platform.notification.RecipientDirectory.Submission;

/**
 * Biến sự kiện nghiệp vụ thành thông báo theo vai trò và phạm vi (FR-027, contracts/events.md mục 4).
 * <ul>
 *   <li>Người nội bộ: có permission tương ứng và thuộc chi nhánh của sự kiện (không có chi nhánh thì không gửi).</li>
 *   <li>Đối tác: chỉ người thuộc đúng đối tác của sự kiện và có permission của cổng đối tác.</li>
 *   <li>Chứng từ: thêm người lập đã nộp (ghi nhận từ {@code document.submitted}).</li>
 *   <li>Nhắc chứng từ của lô: đúng {@code recipientUserId} trong sự kiện; người đó không còn trong bản sao phạm vi
 *       thì chuyển cho người có {@code shipment:manage} trong chi nhánh. Quá hạn thì thêm người có
 *       {@code document:approve} trong chi nhánh.</li>
 * </ul>
 * Mỗi sự kiện xử lý một lần ({@code processed_event}), và mỗi (người dùng, eventId) chỉ có một thông báo.
 */
@Component
public class NotificationConsumer {

    static final String CONSUMER = "platform.notification";

    private static final Logger log = LoggerFactory.getLogger(NotificationConsumer.class);
    private static final String DOCUMENT_SUBMITTED = "document.submitted";
    private static final String SCOPE_CHANGED = "user.scope_changed";
    private static final String SHIPMENT_DOCUMENT_MISSING = "shipment.document_missing";
    private static final String SHIPMENT_OVERDUE_DOCUMENTS = "shipment.overdue_documents";

    /** Quy tắc người nhận theo loại sự kiện: permission nội bộ, permission đối tác (null = không gửi), có theo chi nhánh. */
    private record Rule(String internalPermission, String partnerPermission, boolean branchScoped) {
    }

    private static final Map<String, Rule> RULES = Map.ofEntries(
            Map.entry("order.approved", new Rule("order:read", "order:read", true)),
            Map.entry("order.cancelled", new Rule("order:read", "order:read", true)),
            Map.entry("contract.approved", new Rule("contract:read", null, true)),
            Map.entry("shipment.status_changed", new Rule("shipment:read", "order:read", true)),
            Map.entry("payment.received", new Rule("finance:view", null, true)),
            Map.entry("exchange_rate.updated", new Rule("finance:view", null, false)),
            Map.entry("contract.submitted", new Rule("contract:approve", null, true)),
            Map.entry("order.submitted", new Rule("order:approve", null, true)),
            // AI tự duyệt đơn: báo cho người có quyền xem AI tự duyệt (Giám đốc XNK) trong chi nhánh của đơn.
            Map.entry("order.auto_approved", new Rule("ai_approval:read", null, true)),
            Map.entry(DOCUMENT_SUBMITTED, new Rule("document:approve", null, true)),
            // Đối tác phản hồi đơn: báo nhân viên kinh doanh của chi nhánh.
            Map.entry("order.partner_responded", new Rule("order:update", null, true)),
            Map.entry("lc.deadline_approaching", new Rule("contract:read", null, true)),
            Map.entry("account_item.due_soon", new Rule("payment:record", null, true)),
            Map.entry("account_item.due_today", new Rule("payment:record", null, true)),
            Map.entry("account_item.overdue", new Rule("finance:view", null, true)),
            Map.entry("shipment.free_time_expiring", new Rule("shipment:manage", null, true)),
            // Đã phát sinh phí: document:approve gồm Giám đốc XNK và Logistics.
            Map.entry("shipment.free_time_exceeded", new Rule("document:approve", null, true)));

    private final ObjectMapper json;
    private final IdempotentEventHandler idempotent;
    private final RecipientDirectory directory;
    private final NotificationRepository notifications;
    private final NotificationPreferenceRepository preferences;
    private final EmailSender email;
    private final NotificationPublisher publisher;
    private final AccessContextClient accessContexts;

    public NotificationConsumer(ObjectMapper json, IdempotentEventHandler idempotent, RecipientDirectory directory,
            NotificationRepository notifications, NotificationPreferenceRepository preferences, EmailSender email,
            NotificationPublisher publisher, AccessContextClient accessContexts) {
        this.json = json;
        this.idempotent = idempotent;
        this.directory = directory;
        this.notifications = notifications;
        this.preferences = preferences;
        this.email = email;
        this.publisher = publisher;
        this.accessContexts = accessContexts;
    }

    @KafkaListener(topics = {"xnk.trade.v1", "xnk.logistics.v1", "xnk.finance.v1"}, groupId = CONSUMER)
    public void onBusinessEvent(String message) {
        EventEnvelope envelope = json.readValue(message, EventEnvelope.class);
        String type = envelope.eventType();
        if (DOCUMENT_SUBMITTED.equals(type)) {
            idempotent.handle(CONSUMER, envelope.eventId(), () -> {
                rememberSubmission(envelope);
                notifyByRule(envelope, RULES.get(DOCUMENT_SUBMITTED));
            });
        } else if ("document.approved".equals(type) || "document.rejected".equals(type)) {
            idempotent.handle(CONSUMER, envelope.eventId(), () -> notifyDocument(envelope));
        } else if (SHIPMENT_DOCUMENT_MISSING.equals(type) || SHIPMENT_OVERDUE_DOCUMENTS.equals(type)) {
            idempotent.handle(CONSUMER, envelope.eventId(), () -> notifyShipmentDocuments(envelope));
        } else if (RULES.containsKey(type)) {
            idempotent.handle(CONSUMER, envelope.eventId(), () -> notifyByRule(envelope, RULES.get(type)));
        }
    }

    @KafkaListener(topics = "xnk.master.v1", groupId = CONSUMER)
    public void onMasterEvent(String message) {
        EventEnvelope envelope = json.readValue(message, EventEnvelope.class);
        if (!SCOPE_CHANGED.equals(envelope.eventType())) {
            return;
        }
        idempotent.handle(CONSUMER, envelope.eventId(), () -> syncScope(envelope));
    }

    private void rememberSubmission(EventEnvelope envelope) {
        JsonNode p = envelope.payload();
        UUID submittedBy = uuid(p, "submittedBy");
        if (submittedBy == null) {
            return;
        }
        directory.rememberSubmission(uuid(p, "documentId"), submittedBy, uuid(p, "partnerId"), uuid(p, "branchId"));
    }

    private void notifyDocument(EventEnvelope envelope) {
        JsonNode p = envelope.payload();
        UUID documentId = uuid(p, "documentId");
        Optional<Submission> submission = documentId == null ? Optional.empty() : directory.submissionOf(documentId);
        UUID branch = submission.map(Submission::branchId).orElse(uuid(p, "branchId"));
        UUID partner = submission.map(Submission::partnerId).orElse(uuid(p, "partnerId"));

        Map<UUID, Recipient> recipients = new LinkedHashMap<>();
        submission.map(Submission::submittedBy).ifPresent(submitter -> recipients.put(submitter,
                directory.findByUserId(submitter).orElse(new Recipient(submitter, null, null, null, null, null,
                        null, null))));
        directory.internalWith("document:read", branch, true).forEach(r -> recipients.putIfAbsent(r.userId(), r));
        directory.partnerWith("document:read", partner).forEach(r -> recipients.putIfAbsent(r.userId(), r));

        fanOut(envelope, recipients.values(), documentId == null ? null : "/documents/" + documentId);
    }

    /**
     * Nhắc chứng từ của lô hàng: người nhận do logistics chỉ định; không còn người đó thì chuyển cho người quản lý lô
     * của chi nhánh. Quá hạn thì thêm người duyệt chứng từ của chi nhánh.
     */
    private void notifyShipmentDocuments(EventEnvelope envelope) {
        JsonNode p = envelope.payload();
        UUID designated = uuid(p, "recipientUserId");
        UUID branch = uuid(p, "branchId");
        List<Recipient> recipients = new ArrayList<>();
        Optional<Recipient> known = designated == null ? Optional.empty() : directory.findByUserId(designated);
        known.ifPresentOrElse(recipients::add,
                () -> recipients.addAll(directory.internalWith("shipment:manage", branch, true)));
        if (SHIPMENT_OVERDUE_DOCUMENTS.equals(envelope.eventType())) {
            recipients.addAll(directory.internalWith("document:approve", branch, true));
        }
        fanOut(envelope, recipients, linkFor(envelope.eventType(), p));
    }

    private void notifyByRule(EventEnvelope envelope, Rule rule) {
        JsonNode p = envelope.payload();
        EventEnvelope.Actor actor = envelope.actor();
        UUID branch = uuid(p, "branchId") != null ? uuid(p, "branchId") : (actor == null ? null : actor.branchId());
        UUID partner = uuid(p, "partnerId") != null ? uuid(p, "partnerId") : (actor == null ? null : actor.partnerId());

        List<Recipient> recipients = new ArrayList<>(directory.internalWith(rule.internalPermission(), branch,
                rule.branchScoped()));
        if (rule.partnerPermission() != null) {
            recipients.addAll(directory.partnerWith(rule.partnerPermission(), partner));
        }
        fanOut(envelope, recipients, linkFor(envelope.eventType(), p));
    }

    /** Gửi cho từng người nhận: bỏ người tạo sự kiện, dedupe theo người dùng. */
    private void fanOut(EventEnvelope envelope, java.util.Collection<Recipient> candidates, String link) {
        UUID actorId = envelope.actor() == null ? null : envelope.actor().userId();
        Map<UUID, Recipient> unique = new HashMap<>();
        for (Recipient r : candidates) {
            if (!r.userId().equals(actorId)) {
                unique.putIfAbsent(r.userId(), r);
            }
        }
        Map<String, String> vars = flatten(envelope.payload());
        for (Recipient recipient : unique.values()) {
            deliver(envelope, recipient, vars, link);
        }
    }

    private void deliver(EventEnvelope envelope, Recipient recipient, Map<String, String> vars, String link) {
        String type = envelope.eventType();
        String locale = recipient.locale() == null ? "vi" : recipient.locale();
        var preference = preferences.findByUserIdAndType(recipient.userId(), type);
        boolean inApp = preference == null || preference.isInApp();
        boolean wantsEmail = preference == null || preference.isEmail();

        if (inApp && notifications.existsByUserIdAndEventId(recipient.userId(), envelope.eventId())) {
            return;
        }
        NotificationTemplates.Message message = NotificationTemplates.render(type, locale, vars);
        Notification saved = null;
        if (inApp) {
            saved = notifications.save(new Notification(Ids.newUuidV7(), recipient.userId(), type,
                    message.title(), message.body(), link, envelope.eventId(), Instant.now()));
            pushAfterCommit(recipient.keycloakSub(), NotificationView.from(saved));
        }
        EmailStatus status;
        if (!wantsEmail || recipient.email() == null) {
            status = EmailStatus.SKIPPED;
        } else {
            status = email.send(recipient.email(), locale, message, link);
        }
        if (saved != null) {
            saved.recordEmail(status);
        }
    }

    private void syncScope(EventEnvelope envelope) {
        JsonNode p = envelope.payload();
        String sub = text(p, "keycloakSub");
        if (sub == null) {
            return;
        }
        AccessContext ctx = accessContexts.fetch(sub);
        if (ctx != null) {
            directory.upsertScope(ctx, sub, text(p, "email"), text(p, "locale"));
        }
    }

    private void pushAfterCommit(String keycloakSub, NotificationView view) {
        if (keycloakSub == null) {
            return;
        }
        Runnable push = () -> {
            try {
                publisher.publish(keycloakSub, view);
            } catch (RuntimeException ex) {
                log.warn("Không đẩy được thông báo tới phiên WebSocket: {}", ex.getMessage());
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    push.run();
                }
            });
        } else {
            push.run();
        }
    }

    private static String linkFor(String eventType, JsonNode p) {
        String prefix;
        String idField;
        if (eventType.startsWith("order.")) {
            prefix = "/orders/";
            idField = "orderId";
        } else if (eventType.equals("contract.approved") || eventType.equals("contract.submitted")) {
            prefix = "/contracts/";
            idField = "contractId";
        } else if (eventType.equals(DOCUMENT_SUBMITTED)) {
            prefix = "/documents/";
            idField = "documentId";
        } else if (eventType.startsWith("shipment.")) {
            prefix = "/shipments/";
            idField = "shipmentId";
        } else if (eventType.equals("payment.received")) {
            prefix = "/payments/";
            idField = "paymentId";
        } else if (eventType.equals("lc.deadline_approaching")) {
            prefix = "/letters-of-credit/";
            idField = "lcId";
        } else if (eventType.startsWith("account_item.")) {
            prefix = "/ledger/";
            idField = "accountItemId";
        } else {
            return null;
        }
        String id = text(p, idField);
        return id == null ? null : prefix + id;
    }

    /** Biến cho mẫu: các trường vô hướng của payload (không đọc sâu, không lấy mảng). */
    private static Map<String, String> flatten(JsonNode payload) {
        Map<String, String> vars = new HashMap<>();
        payload.properties().forEach(entry -> {
            JsonNode value = entry.getValue();
            if (value.isValueNode() && !value.isNull()) {
                vars.put(entry.getKey(), value.asString());
            }
        });
        return vars;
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
