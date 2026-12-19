package vn.xnk.master.threshold;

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
import vn.xnk.master.common.BaseEntity;

/** Ngưỡng hợp đồng cần Giám đốc XNK duyệt theo đồng tiền và ngày hiệu lực (data-model.md, approval_threshold). */
@Entity
@Table(name = "approval_threshold")
public class ApprovalThreshold extends BaseEntity {

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal amount;

    @Column(name = "effective_from", nullable = false)
    private LocalDate effectiveFrom;

    protected ApprovalThreshold() {
    }

    public ApprovalThreshold(UUID id, String currency, BigDecimal amount, LocalDate effectiveFrom) {
        super(id);
        this.currency = currency;
        this.amount = amount;
        this.effectiveFrom = effectiveFrom;
    }

    public void changeAmount(BigDecimal newAmount) {
        this.amount = newAmount;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public LocalDate getEffectiveFrom() {
        return effectiveFrom;
    }
}
