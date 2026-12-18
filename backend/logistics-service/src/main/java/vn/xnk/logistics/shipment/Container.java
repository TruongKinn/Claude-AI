package vn.xnk.logistics.shipment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

/** Container của lô hàng. {@code containerNo} duy nhất trong một lô hàng (ràng buộc UNIQUE ở V2). */
@Entity
@Table(name = "container")
public class Container {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "shipment_id", nullable = false, updatable = false)
    private UUID shipmentId;

    @Column(name = "container_no", nullable = false, length = 20)
    private String containerNo;

    @Column(name = "type", length = 10)
    private String type;

    @Column(name = "seal_no", length = 30)
    private String sealNo;

    protected Container() {
    }

    public Container(UUID id, UUID shipmentId, String containerNo, String type, String sealNo) {
        this.id = id;
        this.shipmentId = shipmentId;
        this.containerNo = containerNo;
        this.type = type;
        this.sealNo = sealNo;
    }

    public UUID getId() {
        return id;
    }

    public UUID getShipmentId() {
        return shipmentId;
    }

    public String getContainerNo() {
        return containerNo;
    }

    public String getType() {
        return type;
    }

    public String getSealNo() {
        return sealNo;
    }
}
