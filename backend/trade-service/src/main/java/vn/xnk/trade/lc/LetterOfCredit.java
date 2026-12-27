package vn.xnk.trade.lc;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.common.crypto.MoneyAmountConverter;
import vn.xnk.trade.common.BaseEntity;
import vn.xnk.trade.common.Direction;
import vn.xnk.trade.contract.Contract;

/**
 * Thư tín dụng của hợp đồng (thiết kế F6). {@code partnerId}, {@code branchId}, {@code currency} chụp từ hợp đồng lúc
 * tạo và là thuộc tính phạm vi: {@code ScopeSpecifications} lọc theo tên thuộc tính này.
 */
@Entity
@Table(name = "letter_of_credit")
public class LetterOfCredit extends BaseEntity {

    /** Nội dung người dùng nhập, đã kiểm tra. */
    public record Terms(String lcNo, UUID orderId, String issuingBank, String advisingBank, BigDecimal amount,
            BigDecimal tolerancePercent, LocalDate issueDate, LocalDate expiryDate, LocalDate latestShipmentDate,
            int presentationDays, LocalDate shippedDate, String note) {
    }

    @Column(name = "lc_no", nullable = false, length = 50)
    private String lcNo;

    @Column(name = "contract_id", nullable = false, updatable = false)
    private UUID contractId;

    @Column(name = "contract_no", nullable = false, updatable = false, length = 30)
    private String contractNo;

    @Column(name = "order_id")
    private UUID orderId;

    @Column(name = "partner_id", nullable = false, updatable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Enumerated(EnumType.STRING)
    @Column(name = "direction", nullable = false, updatable = false, length = 10)
    private Direction direction;

    @Column(name = "issuing_bank", nullable = false, length = 200)
    private String issuingBank;

    @Column(name = "advising_bank", length = 200)
    private String advisingBank;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, updatable = false, length = 3)
    private String currency;

    @Column(name = "amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal amount;

    @Column(name = "tolerance_percent", precision = 4, scale = 2)
    private BigDecimal tolerancePercent;

    @Column(name = "issue_date", nullable = false)
    private LocalDate issueDate;

    @Column(name = "expiry_date", nullable = false)
    private LocalDate expiryDate;

    @Column(name = "latest_shipment_date", nullable = false)
    private LocalDate latestShipmentDate;

    @Column(name = "presentation_days", nullable = false)
    private int presentationDays;

    @Column(name = "shipped_date")
    private LocalDate shippedDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private LcStatus status;

    @Column(name = "note", length = 1000)
    private String note;

    /** Nhóm sắp xếp của danh sách: 0 còn hạn phải theo dõi, 1 đang mở nhưng không có hạn, 2 đã đóng. Chỉ đọc. */
    @Formula("CASE WHEN status IN ('ISSUED', 'DISCREPANT') THEN 0 WHEN status IN ('PAID', 'CANCELLED') THEN 2 ELSE 1 END")
    private int listRank;

    /**
     * Ngày sắp xếp trong nhóm: cùng quy tắc với {@link LcDeadlines#next}, nhóm không có hạn dùng ngày hết hạn. LEAST của
     * PostgreSQL bỏ qua null, nên chưa có ngày giao hàng thì lấy ngày hết hạn. Đổi quy tắc thì đổi cả hai nơi. Chỉ đọc.
     */
    @Formula("""
            CASE WHEN status = 'ISSUED' AND shipped_date IS NULL THEN latest_shipment_date
                 WHEN status IN ('ISSUED', 'DISCREPANT') THEN LEAST(expiry_date, shipped_date + presentation_days)
                 ELSE expiry_date END""")
    private LocalDate listDate;

    protected LetterOfCredit() {
    }

    public LetterOfCredit(UUID id, Contract contract, Terms terms) {
        super(id);
        this.contractId = contract.getId();
        this.contractNo = contract.getNo();
        this.partnerId = contract.getPartnerId();
        this.branchId = contract.getBranchId();
        this.direction = contract.getDirection();
        this.currency = contract.getCurrency();
        this.status = LcStatus.DRAFT;
        apply(terms);
    }

    public final void apply(Terms terms) {
        this.lcNo = terms.lcNo();
        this.orderId = terms.orderId();
        this.issuingBank = terms.issuingBank();
        this.advisingBank = terms.advisingBank();
        this.amount = terms.amount();
        this.tolerancePercent = terms.tolerancePercent();
        this.issueDate = terms.issueDate();
        this.expiryDate = terms.expiryDate();
        this.latestShipmentDate = terms.latestShipmentDate();
        this.presentationDays = terms.presentationDays();
        this.shippedDate = terms.shippedDate();
        this.note = terms.note();
    }

    public void changeStatus(LcStatus next) {
        this.status = next;
    }

    /** Điền ngày giao hàng từ lô hàng đầu tiên; đã có ngày thì giữ nguyên. Trả true nếu vừa điền. */
    public boolean fillShippedDate(LocalDate date) {
        if (shippedDate != null) {
            return false;
        }
        this.shippedDate = date;
        return true;
    }

    int getListRank() {
        return listRank;
    }

    LocalDate getListDate() {
        return listDate;
    }

    public String getLcNo() {
        return lcNo;
    }

    public UUID getContractId() {
        return contractId;
    }

    public String getContractNo() {
        return contractNo;
    }

    public UUID getOrderId() {
        return orderId;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public Direction getDirection() {
        return direction;
    }

    public String getIssuingBank() {
        return issuingBank;
    }

    public String getAdvisingBank() {
        return advisingBank;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public BigDecimal getTolerancePercent() {
        return tolerancePercent;
    }

    public LocalDate getIssueDate() {
        return issueDate;
    }

    public LocalDate getExpiryDate() {
        return expiryDate;
    }

    public LocalDate getLatestShipmentDate() {
        return latestShipmentDate;
    }

    public int getPresentationDays() {
        return presentationDays;
    }

    public LocalDate getShippedDate() {
        return shippedDate;
    }

    public LcStatus getStatus() {
        return status;
    }

    public String getNote() {
        return note;
    }
}
