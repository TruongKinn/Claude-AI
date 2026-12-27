package vn.xnk.logistics.shipment;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import vn.xnk.common.crypto.MoneyAmountConverter;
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

    /** Số ngày miễn phí lưu tại cảng; null nghĩa là không theo dõi demurrage. */
    @Column(name = "demurrage_free_days")
    private Integer demurrageFreeDays;

    /** Số ngày miễn phí giữ vỏ; null nghĩa là không theo dõi detention. */
    @Column(name = "detention_free_days")
    private Integer detentionFreeDays;

    @Convert(converter = MoneyAmountConverter.class)
    @Column(name = "demurrage_daily_rate", length = 256)
    private BigDecimal demurrageDailyRate;

    @Convert(converter = MoneyAmountConverter.class)
    @Column(name = "detention_daily_rate", length = 256)
    private BigDecimal detentionDailyRate;

    /** Không đặt tên {@code currency}: ScopeSpecifications sẽ lọc lô hàng theo phạm vi đồng tiền của thuộc tính đó. */
    @Column(name = "free_time_currency", length = 3)
    private String freeTimeCurrency;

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
        if (mode != ShipmentMode.SEA) {
            setFreeTime(null, null, null, null, null); // phí lưu container chỉ áp cho lô SEA
        }
    }

    /** Thay toàn bộ điều kiện miễn phí và đơn giá lưu container. */
    public void setFreeTime(Integer demurrageFreeDays, Integer detentionFreeDays, BigDecimal demurrageDailyRate,
            BigDecimal detentionDailyRate, String currency) {
        this.demurrageFreeDays = demurrageFreeDays;
        this.detentionFreeDays = detentionFreeDays;
        this.demurrageDailyRate = demurrageDailyRate;
        this.detentionDailyRate = detentionDailyRate;
        this.freeTimeCurrency = currency;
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

    public Integer getDemurrageFreeDays() {
        return demurrageFreeDays;
    }

    public Integer getDetentionFreeDays() {
        return detentionFreeDays;
    }

    public BigDecimal getDemurrageDailyRate() {
        return demurrageDailyRate;
    }

    public BigDecimal getDetentionDailyRate() {
        return detentionDailyRate;
    }

    public String getFreeTimeCurrency() {
        return freeTimeCurrency;
    }
}
