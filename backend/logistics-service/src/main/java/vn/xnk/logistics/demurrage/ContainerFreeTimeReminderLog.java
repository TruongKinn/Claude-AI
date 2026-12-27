package vn.xnk.logistics.demurrage;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Một lần đã nhắc phí lưu: chống gửi lại cùng container và loại phí trong cùng ngày (UNIQUE ở V1001). */
@Entity
@Table(name = "container_free_time_reminder_log")
public class ContainerFreeTimeReminderLog {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "shipment_id", nullable = false, updatable = false)
    private UUID shipmentId;

    @Column(name = "container_no", nullable = false, updatable = false, length = 20)
    private String containerNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, updatable = false, length = 10)
    private StorageKind kind;

    @Column(name = "remind_on", nullable = false, updatable = false)
    private LocalDate remindOn;

    @Column(name = "event_type", nullable = false, updatable = false, length = 50)
    private String eventType;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ContainerFreeTimeReminderLog() {
    }

    public ContainerFreeTimeReminderLog(UUID id, UUID shipmentId, String containerNo, StorageKind kind,
            LocalDate remindOn, String eventType, Instant createdAt) {
        this.id = id;
        this.shipmentId = shipmentId;
        this.containerNo = containerNo;
        this.kind = kind;
        this.remindOn = remindOn;
        this.eventType = eventType;
        this.createdAt = createdAt;
    }

    public UUID getShipmentId() {
        return shipmentId;
    }

    public String getContainerNo() {
        return containerNo;
    }

    public StorageKind getKind() {
        return kind;
    }
}
