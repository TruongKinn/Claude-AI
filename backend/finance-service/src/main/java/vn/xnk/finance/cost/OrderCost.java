package vn.xnk.finance.cost;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.common.crypto.MoneyAmountConverter;
import vn.xnk.finance.common.AuditableEntity;

/**
 * Chi phí của một đơn, quy đổi VND theo tỷ giá ngày chi phí ({@code rateId}). Không sửa sau khi ghi, chỉ hủy kèm lý do. Không mang
 * phạm vi riêng: chỉ đọc hoặc ghi sau khi đã kiểm phạm vi trên đơn.
 */
@Entity
@Table(name = "order_cost")
public class OrderCost extends AuditableEntity {

    @Column(name = "order_id", nullable = false, updatable = false)
    private UUID orderId;

    @Enumerated(EnumType.STRING)
    @Column(name = "cost_type", nullable = false, updatable = false, length = 12)
    private CostType costType;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, updatable = false, length = 3)
    private String currency;

    @Column(name = "amount", nullable = false, updatable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal amount;

    @Column(name = "base_amount", nullable = false, updatable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal baseAmount;

    @Column(name = "rate_id", updatable = false)
    private UUID rateId;

    @Column(name = "cost_date", nullable = false, updatable = false)
    private LocalDate costDate;

    @Column(name = "note", updatable = false, length = 500)
    private String note;

    @Column(name = "voided", nullable = false)
    private boolean voided;

    @Column(name = "void_reason", length = 1000)
    private String voidReason;

    protected OrderCost() {
    }

    public OrderCost(UUID id, UUID actorId, UUID orderId, CostType costType, String currency, BigDecimal amount,
            BigDecimal baseAmount, UUID rateId, LocalDate costDate, String note) {
        super(id, actorId);
        this.orderId = orderId;
        this.costType = costType;
        this.currency = currency;
        this.amount = amount;
        this.baseAmount = baseAmount;
        this.rateId = rateId;
        this.costDate = costDate;
        this.note = note;
    }

    public void markVoided(String reason, UUID actorId) {
        this.voided = true;
        this.voidReason = reason;
        touch(actorId);
    }

    public UUID getOrderId() {
        return orderId;
    }

    public CostType getCostType() {
        return costType;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public BigDecimal getBaseAmount() {
        return baseAmount;
    }

    public UUID getRateId() {
        return rateId;
    }

    public LocalDate getCostDate() {
        return costDate;
    }

    public String getNote() {
        return note;
    }

    public boolean isVoided() {
        return voided;
    }

    public String getVoidReason() {
        return voidReason;
    }
}
