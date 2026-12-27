package vn.xnk.trade.contract;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.trade.common.BaseEntity;
import vn.xnk.trade.common.Direction;

/**
 * Hợp đồng ngoại thương (data-model.md mục 2). {@code partnerId}, {@code branchId}, {@code currency} là thuộc tính
 * phạm vi: {@code ScopeSpecifications} lọc theo tên thuộc tính này.
 */
@Entity
@Table(name = "contract")
public class Contract extends BaseEntity {

    @Column(name = "no", nullable = false, unique = true, length = 30)
    private String no;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Enumerated(EnumType.STRING)
    @Column(name = "direction", nullable = false, length = 10)
    private Direction direction;

    @Enumerated(EnumType.STRING)
    @Column(name = "incoterm", nullable = false, length = 3)
    private Incoterm incoterm;

    @Column(name = "incoterm_place", length = 200)
    private String incotermPlace;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "total_value", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal totalValue;

    @Column(name = "signed_date", nullable = false)
    private LocalDate signedDate;

    @Column(name = "valid_from")
    private LocalDate validFrom;

    @Column(name = "valid_to")
    private LocalDate validTo;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ContractStatus status;

    @Column(name = "submitted_by")
    private UUID submittedBy;

    @Column(name = "approved_by")
    private UUID approvedBy;

    @Column(name = "reject_reason", length = 1000)
    private String rejectReason;

    /** Điều khoản thanh toán theo thứ tự; rỗng là chưa thỏa thuận. Nạp theo lô để danh sách không bị N+1. */
    @ElementCollection
    @CollectionTable(name = "contract_payment_term", joinColumns = @JoinColumn(name = "contract_id"))
    @OrderColumn(name = "seq", nullable = false)
    @BatchSize(size = 50)
    private List<PaymentTerm> paymentTerms = new ArrayList<>();

    protected Contract() {
    }

    public Contract(UUID id, String no, UUID partnerId, UUID branchId, Direction direction, Incoterm incoterm,
            String incotermPlace, String currency, BigDecimal totalValue, LocalDate signedDate, LocalDate validFrom,
            LocalDate validTo) {
        super(id);
        this.no = no;
        this.partnerId = partnerId;
        this.branchId = branchId;
        this.direction = direction;
        this.incoterm = incoterm;
        this.incotermPlace = incotermPlace;
        this.currency = currency;
        this.totalValue = totalValue;
        this.signedDate = signedDate;
        this.validFrom = validFrom;
        this.validTo = validTo;
        this.status = ContractStatus.DRAFT;
    }

    /** Cập nhật nội dung do người lập sửa; trạng thái do máy trạng thái quyết định. */
    public void update(UUID partnerId, UUID branchId, Direction direction, Incoterm incoterm, String incotermPlace,
            String currency, BigDecimal totalValue, LocalDate signedDate, LocalDate validFrom, LocalDate validTo) {
        this.partnerId = partnerId;
        this.branchId = branchId;
        this.direction = direction;
        this.incoterm = incoterm;
        this.incotermPlace = incotermPlace;
        this.currency = currency;
        this.totalValue = totalValue;
        this.signedDate = signedDate;
        this.validFrom = validFrom;
        this.validTo = validTo;
    }

    /** Thay toàn bộ điều khoản; không đổi gì thì giữ nguyên để không tăng phiên bản vô ích. */
    public void replacePaymentTerms(List<PaymentTerm> terms) {
        if (!List.copyOf(paymentTerms).equals(terms)) {
            paymentTerms.clear();
            paymentTerms.addAll(terms);
        }
    }

    public void changeStatus(ContractStatus next) {
        this.status = next;
    }

    public void markSubmittedBy(UUID userId) {
        this.submittedBy = userId;
    }

    public void markApprovedBy(UUID userId) {
        this.approvedBy = userId;
    }

    public void rejectWith(String reason) {
        this.rejectReason = reason;
    }

    public String getNo() {
        return no;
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

    public Incoterm getIncoterm() {
        return incoterm;
    }

    public String getIncotermPlace() {
        return incotermPlace;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getTotalValue() {
        return totalValue;
    }

    public LocalDate getSignedDate() {
        return signedDate;
    }

    public LocalDate getValidFrom() {
        return validFrom;
    }

    public LocalDate getValidTo() {
        return validTo;
    }

    public List<PaymentTerm> getPaymentTerms() {
        return List.copyOf(paymentTerms);
    }

    public ContractStatus getStatus() {
        return status;
    }

    public UUID getSubmittedBy() {
        return submittedBy;
    }

    public UUID getApprovedBy() {
        return approvedBy;
    }

    public String getRejectReason() {
        return rejectReason;
    }
}
