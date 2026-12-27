package vn.xnk.logistics.reminder;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.jobs.JobOutcome;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.util.Ids;
import vn.xnk.logistics.common.LogisticsEventPublisher;
import vn.xnk.logistics.document.Document;
import vn.xnk.logistics.document.DocumentRepository;
import vn.xnk.logistics.document.DocumentSource;
import vn.xnk.logistics.document.ShipmentDocumentChecklist;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.DocInput;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.Result;
import vn.xnk.logistics.reminder.ReminderPolicy.Reminder;
import vn.xnk.logistics.shipment.Shipment;
import vn.xnk.logistics.shipment.ShipmentRepository;
import vn.xnk.logistics.shipment.ShipmentStatus;

/**
 * Quét các lô chưa kết thúc và phát nhắc chứng từ thiếu (FR-037: chạy lại an toàn, không gửi trùng trong ngày).
 * Chạy không có ngữ cảnh người dùng nên không áp phạm vi; quyền đã được kiểm khi lô và chứng từ được tạo.
 */
@Component
public class ShipmentReminderJob {

    public static final String JOB = "shipment-document-reminder";
    public static final String LOCK = "logistics-shipment-reminder";

    static final String EVENT_MISSING = "shipment.document_missing";
    static final String EVENT_OVERDUE = "shipment.overdue_documents";
    static final String ALL = "ALL";

    private static final Set<ShipmentStatus> OPEN = EnumSet.of(ShipmentStatus.PLANNED, ShipmentStatus.BOOKED,
            ShipmentStatus.IN_TRANSIT, ShipmentStatus.ARRIVED, ShipmentStatus.CUSTOMS_CLEARANCE);

    private final ShipmentRepository shipments;
    private final DocumentRepository documents;
    private final ShipmentReminderLogRepository log;
    private final LogisticsEventPublisher events;

    public ShipmentReminderJob(ShipmentRepository shipments, DocumentRepository documents,
            ShipmentReminderLogRepository log, LogisticsEventPublisher events) {
        this.shipments = shipments;
        this.documents = documents;
        this.log = log;
        this.events = events;
    }

    @Transactional
    public JobOutcome run(LocalDate today) {
        List<Shipment> open = shipments.findAll((root, query, cb) -> root.get("status").in(OPEN));
        int sent = 0;
        for (Shipment shipment : open) {
            List<Document> docs = documents.findAll((root, query, cb) ->
                    cb.equal(root.get("shipmentId"), shipment.getId()));
            List<DocInput> inputs = docs.stream()
                    .map(d -> new DocInput(d.getType(), d.getStatus(), d.getNo()))
                    .toList();
            Result result = ShipmentDocumentChecklist.evaluate(shipment.getMode(), shipment.getStatus(), inputs, true);
            for (Reminder reminder : ReminderPolicy.decide(today, shipment.getEta(), shipment.getStatus(), result)) {
                if (send(today, shipment, docs, reminder)) {
                    sent++;
                }
            }
        }
        return JobOutcome.completed(sent, null, null);
    }

    /** Trả true nếu đã phát mới; false nếu việc này đã nhắc trong ngày. */
    private boolean send(LocalDate today, Shipment shipment, List<Document> docs, Reminder reminder) {
        String typeKey = reminder.documentType() == null ? ALL : reminder.documentType().name();
        String kind = reminder.kind().name();
        if (log.existsByShipmentIdAndDocumentTypeAndRemindOnAndKind(shipment.getId(), typeKey, today, kind)) {
            return false;
        }
        UUID recipient = recipientOf(shipment, docs, reminder);
        String eventType = reminder.kind() == ReminderPolicy.ReminderKind.DOCUMENT_MISSING
                ? EVENT_MISSING : EVENT_OVERDUE;
        Map<String, Object> payload = new HashMap<>();
        payload.put("shipmentId", shipment.getId().toString());
        payload.put("no", shipment.getNo());
        payload.put("orderId", shipment.getOrderId().toString());
        payload.put("partnerId", shipment.getPartnerId().toString());
        payload.put("branchId", shipment.getBranchId().toString());
        payload.put("recipientUserId", recipient.toString());
        payload.put("documentType", reminder.documentType() == null ? ALL : reminder.documentType().name());
        // ReminderPolicy không nhắc lô chưa có ETA nên eta luôn có giá trị ở đây.
        payload.put("etaDate", BusinessDates.businessDate(shipment.getEta()).toString());
        events.publish(eventType, "Shipment", shipment.getId(), EventEnvelope.Actor.system(JOB), payload);
        log.save(new ShipmentReminderLog(Ids.newUuidV7(), shipment.getId(), typeKey, today,
                recipient, kind, Instant.now()));
        return true;
    }

    /** Nhắc thiếu: người lập chứng từ loại đó nếu đã có; chưa có, hoặc do đối tác lập, thì người tạo lô. Quá ETA: người tạo lô. */
    private static UUID recipientOf(Shipment shipment, List<Document> docs, Reminder reminder) {
        if (reminder.documentType() != null) {
            for (Document d : docs) {
                if (d.getType() == reminder.documentType() && d.getSource() == DocumentSource.INTERNAL) {
                    return d.getCreatedBy();
                }
            }
        }
        return shipment.getCreatedBy();
    }
}
