package vn.xnk.logistics.reminder;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Một lần đã nhắc: chống gửi lại cùng việc trong cùng ngày (ràng buộc UNIQUE ở V5). */
@Entity
@Table(name = "shipment_reminder_log")
public class ShipmentReminderLog {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "shipment_id", nullable = false, updatable = false)
    private UUID shipmentId;

    /** Tên loại chứng từ, hoặc {@code ALL} cho nhắc quá ETA. */
    @Column(name = "document_type", nullable = false, updatable = false, length = 30)
    private String documentType;

    @Column(name = "remind_on", nullable = false, updatable = false)
    private LocalDate remindOn;

    @Column(name = "recipient_user_id", nullable = false, updatable = false)
    private UUID recipientUserId;

    @Column(name = "kind", nullable = false, updatable = false, length = 20)
    private String kind;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ShipmentReminderLog() {
    }

    public ShipmentReminderLog(UUID id, UUID shipmentId, String documentType, LocalDate remindOn, UUID recipientUserId,
            String kind, Instant createdAt) {
        this.id = id;
        this.shipmentId = shipmentId;
        this.documentType = documentType;
        this.remindOn = remindOn;
        this.recipientUserId = recipientUserId;
        this.kind = kind;
        this.createdAt = createdAt;
    }
}
