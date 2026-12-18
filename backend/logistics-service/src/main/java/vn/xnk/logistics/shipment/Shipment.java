package vn.xnk.logistics.shipment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import vn.xnk.logistics.common.AuditableEntity;

/**
 * Lô hàng, tạo từ đơn đã duyệt (FR-016). {@code branchId} và {@code partnerId} sao chép từ đơn khi tạo để
 * {@code ScopeSpecifications} lọc theo phạm vi.
 */
@Entity
@Table(name = "shipment")
public class Shipment extends AuditableEntity {

    @Column(name = "no", nullable = false, length = 40)
    private String no;

    @Column(name = "order_id", nullable = false)
    private UUID orderId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Enumerated(EnumType.STRING)
    @Column(name = "mode", nullable = false, length = 3)
    private ShipmentMode mode;

    @Column(name = "carrier", length = 100)
    private String carrier;

    @Column(name = "bl_no", length = 50)
    private String blNo;

    @Column(name = "awb_no", length = 50)
    private String awbNo;

    @Column(name = "etd")
    private Instant etd;

    @Column(name = "eta")
    private Instant eta;

    @Column(name = "atd")
    private Instant atd;

    @Column(name = "ata")
    private Instant ata;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ShipmentStatus status;

    protected Shipment() {
    }

    public Shipment(UUID id, String no, UUID orderId, UUID branchId, UUID partnerId, UUID actorId) {
        super(id, actorId);
        this.no = no;
        this.orderId = orderId;
        this.branchId = branchId;
        this.partnerId = partnerId;
        this.status = ShipmentStatus.PLANNED;
    }

    public void updateDetails(ShipmentMode mode, String carrier, String blNo, String awbNo, Instant etd, Instant eta) {
        this.mode = mode;
        this.carrier = carrier;
        this.blNo = blNo;
        this.awbNo = awbNo;
        this.etd = etd;
        this.eta = eta;
    }

    /** Đổi trạng thái đã được máy trạng thái chấp nhận; ghi thời điểm khởi hành và đến cảng khi chuyển sang đó. */
    public void moveTo(ShipmentStatus next, Instant at) {
        this.status = next;
        if (next == ShipmentStatus.IN_TRANSIT) {
            this.atd = at;
        } else if (next == ShipmentStatus.ARRIVED) {
            this.ata = at;
        }
    }

    public String getNo() {
        return no;
    }

    public UUID getOrderId() {
        return orderId;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public ShipmentMode getMode() {
        return mode;
    }

    public String getCarrier() {
        return carrier;
    }

    public String getBlNo() {
        return blNo;
    }

    public String getAwbNo() {
        return awbNo;
    }

    public Instant getEtd() {
        return etd;
    }

    public Instant getEta() {
        return eta;
    }

    public Instant getAtd() {
        return atd;
    }

    public Instant getAta() {
        return ata;
    }

    public ShipmentStatus getStatus() {
        return status;
    }
}
