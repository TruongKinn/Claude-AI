package vn.xnk.finance.ledger;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.finance.common.AuditableEntity;

/**
 * Công nợ phải thu (AR) hoặc phải trả (AP) của một đơn (data-model.md account_item). Trạng thái: OPEN, PARTIAL, SETTLED,
 * CANCELLED. {@code originalAmount} không đổi; chênh lệch tỷ giá ghi riêng ở revaluation_entry.
 */
@Entity
@Table(name = "account_item")
public class AccountItem extends AuditableEntity {

    public static final String OPEN = "OPEN";
    public static final String PARTIAL = "PARTIAL";
    public static final String SETTLED = "SETTLED";
    public static final String CANCELLED = "CANCELLED";

    @Column(name = "kind", nullable = false, length = 2)
    private String kind;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Column(name = "order_id")
    private UUID orderId;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "original_amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal originalAmount;

    @Column(name = "outstanding_amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal outstandingAmount;

    @Column(name = "base_amount")
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal baseAmount;

    @Column(name = "txn_date", nullable = false)
    private LocalDate txnDate;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "rate_id")
    private UUID rateId;

    @Column(name = "status", nullable = false, length = 10)
    private String status;

    protected AccountItem() {
    }

    public AccountItem(UUID id, UUID actorId, String kind, UUID partnerId, UUID branchId, UUID orderId,
            String currency, BigDecimal amount, BigDecimal baseAmount, LocalDate txnDate, UUID rateId) {
        super(id, actorId);
        this.kind = kind;
        this.partnerId = partnerId;
        this.branchId = branchId;
        this.orderId = orderId;
        this.currency = currency;
        this.originalAmount = amount;
        this.outstandingAmount = amount;
        this.baseAmount = baseAmount;
        this.txnDate = txnDate;
        this.rateId = rateId;
        this.status = OPEN;
    }

    /** Ghi nhận một phần hoặc toàn bộ số đã phân bổ: OPEN sang PARTIAL sang SETTLED. */
    public void applyPayment(BigDecimal allocated, UUID actorId) {
        if (allocated.signum() <= 0 || allocated.compareTo(outstandingAmount) > 0) {
            throw new IllegalStateException("Phân bổ vượt số còn lại của công nợ");
        }
        this.outstandingAmount = outstandingAmount.subtract(allocated);
        if (outstandingAmount.signum() == 0) {
            this.status = SETTLED;
        } else if (outstandingAmount.compareTo(originalAmount) < 0) {
            this.status = PARTIAL;
        } else {
            this.status = OPEN;
        }
        touch(actorId);
    }

    public void cancel(UUID actorId) {
        this.status = CANCELLED;
        touch(actorId);
    }

    /** Đổi tỷ giá đang dùng để định giá công nợ (đánh giá lại); số gốc giữ nguyên. */
    public void revalue(UUID newRateId, UUID actorId) {
        this.rateId = newRateId;
        touch(actorId);
    }

    public String getKind() {
        return kind;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public UUID getOrderId() {
        return orderId;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getOriginalAmount() {
        return originalAmount;
    }

    public BigDecimal getOutstandingAmount() {
        return outstandingAmount;
    }

    public BigDecimal getBaseAmount() {
        return baseAmount;
    }

    public LocalDate getTxnDate() {
        return txnDate;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public UUID getRateId() {
        return rateId;
    }

    public String getStatus() {
        return status;
    }
}
