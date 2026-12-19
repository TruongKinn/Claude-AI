package vn.xnk.finance.ledger;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Phân bổ một khoản thanh toán vào một khoản công nợ; {@code rateId} là tỷ giá ngày thanh toán (data-model.md). */
@Entity
@Table(name = "payment_allocation")
public class PaymentAllocation {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "payment_id", nullable = false)
    private UUID paymentId;

    @Column(name = "account_item_id", nullable = false)
    private UUID accountItemId;

    @Column(name = "amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal amount;

    @Column(name = "rate_id")
    private UUID rateId;

    @Column(name = "base_amount")
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal baseAmount;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PaymentAllocation() {
    }

    public PaymentAllocation(UUID id, UUID paymentId, UUID accountItemId, BigDecimal amount, UUID rateId,
            BigDecimal baseAmount, UUID partnerId, UUID branchId, String currency) {
        this.id = id;
        this.paymentId = paymentId;
        this.accountItemId = accountItemId;
        this.amount = amount;
        this.rateId = rateId;
        this.baseAmount = baseAmount;
        this.partnerId = partnerId;
        this.branchId = branchId;
        this.currency = currency;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getPaymentId() {
        return paymentId;
    }

    public UUID getAccountItemId() {
        return accountItemId;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public UUID getRateId() {
        return rateId;
    }

    public BigDecimal getBaseAmount() {
        return baseAmount;
    }
}
