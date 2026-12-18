package vn.xnk.logistics.shipment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Một dòng lịch sử trạng thái lô hàng. Chỉ thêm, không có setter (trigger ở V2 chặn sửa và xóa). */
@Entity
@Table(name = "shipment_status_history")
public class ShipmentStatusHistory {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "shipment_id", nullable = false, updatable = false)
    private UUID shipmentId;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 20, updatable = false)
    private ShipmentStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false, length = 20, updatable = false)
    private ShipmentStatus toStatus;

    @Column(name = "actor_id", nullable = false, updatable = false)
    private UUID actorId;

    @Column(name = "note", length = 1000, updatable = false)
    private String note;

    @Column(name = "at", nullable = false, updatable = false)
    private Instant at;

    protected ShipmentStatusHistory() {
    }

    public ShipmentStatusHistory(UUID id, UUID shipmentId, ShipmentStatus fromStatus, ShipmentStatus toStatus,
            UUID actorId, String note, Instant at) {
        this.id = id;
        this.shipmentId = shipmentId;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.actorId = actorId;
        this.note = note;
        this.at = at;
    }

    public UUID getId() {
        return id;
    }

    public UUID getShipmentId() {
        return shipmentId;
    }

    public ShipmentStatus getFromStatus() {
        return fromStatus;
    }

    public ShipmentStatus getToStatus() {
        return toStatus;
    }

    public UUID getActorId() {
        return actorId;
    }

    public String getNote() {
        return note;
    }

    public Instant getAt() {
        return at;
    }
}
