package vn.xnk.logistics.shipment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Một lần đổi ETA của lô hàng. Chỉ thêm, không có setter (trigger ở V5 chặn sửa và xóa). */
@Entity
@Table(name = "shipment_eta_history")
public class ShipmentEtaHistory {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "shipment_id", nullable = false, updatable = false)
    private UUID shipmentId;

    @Column(name = "old_eta", updatable = false)
    private Instant oldEta;

    @Column(name = "new_eta", updatable = false)
    private Instant newEta;

    @Column(name = "actor_id", nullable = false, updatable = false)
    private UUID actorId;

    @Column(name = "at", nullable = false, updatable = false)
    private Instant at;

    protected ShipmentEtaHistory() {
    }

    public ShipmentEtaHistory(UUID id, UUID shipmentId, Instant oldEta, Instant newEta, UUID actorId, Instant at) {
        this.id = id;
        this.shipmentId = shipmentId;
        this.oldEta = oldEta;
        this.newEta = newEta;
        this.actorId = actorId;
        this.at = at;
    }

    public UUID getId() {
        return id;
    }

    public UUID getShipmentId() {
        return shipmentId;
    }

    public Instant getOldEta() {
        return oldEta;
    }

    public Instant getNewEta() {
        return newEta;
    }

    public UUID getActorId() {
        return actorId;
    }

    public Instant getAt() {
        return at;
    }
}
