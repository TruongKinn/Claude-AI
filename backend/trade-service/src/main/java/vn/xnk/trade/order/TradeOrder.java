package vn.xnk.trade.order;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.trade.common.BaseEntity;
import vn.xnk.trade.common.Direction;

/**
 * Đơn hàng (data-model.md mục 2). Kế thừa {@code partnerId}, {@code branchId}, {@code currency}, {@code direction}
 * từ hợp đồng khi tạo và không đổi sau đó.
 */
@Entity
@Table(name = "trade_order")
public class TradeOrder extends BaseEntity {

    @Column(name = "no", nullable = false, unique = true, length = 30)
    private String no;

    @Column(name = "contract_id", nullable = false)
    private UUID contractId;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Enumerated(EnumType.STRING)
    @Column(name = "direction", nullable = false, length = 10)
    private Direction direction;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "order_date", nullable = false)
    private LocalDate orderDate;

    @Column(name = "total_amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal totalAmount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private OrderStatus status;

    @Column(name = "submitted_by")
    private UUID submittedBy;

    @Column(name = "approved_by")
    private UUID approvedBy;

    @Enumerated(EnumType.STRING)
    @Column(name = "origin", nullable = false, length = 20)
    private OrderOrigin origin = OrderOrigin.MANUAL;

    @Enumerated(EnumType.STRING)
    @Column(name = "approval_mode", length = 10)
    private ApprovalMode approvalMode;

    @Column(name = "reject_reason", length = 1000)
    private String rejectReason;

    @Column(name = "cancel_reason", length = 1000)
    private String cancelReason;

    /** Phản hồi của đối tác trên cổng; không ảnh hưởng luồng nội bộ. */
    @Enumerated(EnumType.STRING)
    @Column(name = "partner_confirmation", nullable = false, length = 20)
    private PartnerConfirmation partnerConfirmation = PartnerConfirmation.PENDING;

    @Column(name = "partner_note", length = 1000)
    private String partnerNote;

    @Column(name = "partner_responded_at")
    private Instant partnerRespondedAt;

    @OneToMany(mappedBy = "tradeOrder", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("lineNo ASC")
    private List<OrderLine> lines = new ArrayList<>();

    protected TradeOrder() {
    }

    public TradeOrder(UUID id, String no, UUID contractId, UUID partnerId, UUID branchId, Direction direction,
            String currency, LocalDate orderDate) {
        super(id);
        this.no = no;
        this.contractId = contractId;
        this.partnerId = partnerId;
        this.branchId = branchId;
        this.direction = direction;
        this.currency = currency;
        this.orderDate = orderDate;
        this.totalAmount = BigDecimal.ZERO;
        this.status = OrderStatus.DRAFT;
    }

    public void replaceLines(List<OrderLine> newLines, BigDecimal total) {
        lines.clear();
        lines.addAll(newLines);
        this.totalAmount = total;
    }

    public void updateDate(LocalDate date) {
        this.orderDate = date;
    }

    public void changeStatus(OrderStatus next) {
        this.status = next;
    }

    public void markSubmittedBy(UUID userId) {
        this.submittedBy = userId;
    }

    public void markApprovedBy(UUID userId) {
        this.approvedBy = userId;
        this.approvalMode = ApprovalMode.HUMAN;
    }

    /** AI tự duyệt: {@code approvedBy} là danh tính AI, khác người nộp (ràng buộc ck_order_no_self_approval). */
    public void markApprovedByAi(UUID aiApproverId) {
        this.approvedBy = aiApproverId;
        this.approvalMode = ApprovalMode.AI;
    }

    public void markOrigin(OrderOrigin origin) {
        this.origin = origin == null ? OrderOrigin.MANUAL : origin;
    }

    public void rejectWith(String reason) {
        this.rejectReason = reason;
    }

    public void cancelWith(String reason) {
        this.cancelReason = reason;
    }

    public void recordPartnerResponse(PartnerConfirmation response, String note, Instant at) {
        this.partnerConfirmation = response;
        this.partnerNote = note;
        this.partnerRespondedAt = at;
    }

    public PartnerConfirmation getPartnerConfirmation() {
        return partnerConfirmation;
    }

    public String getPartnerNote() {
        return partnerNote;
    }

    public Instant getPartnerRespondedAt() {
        return partnerRespondedAt;
    }

    public String getNo() {
        return no;
    }

    public UUID getContractId() {
        return contractId;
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

    public String getCurrency() {
        return currency;
    }

    public LocalDate getOrderDate() {
        return orderDate;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public UUID getSubmittedBy() {
        return submittedBy;
    }

    public OrderOrigin getOrigin() {
        return origin;
    }

    public ApprovalMode getApprovalMode() {
        return approvalMode;
    }

    public UUID getApprovedBy() {
        return approvedBy;
    }

    public String getRejectReason() {
        return rejectReason;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public List<OrderLine> getLines() {
        return List.copyOf(lines);
    }
}
