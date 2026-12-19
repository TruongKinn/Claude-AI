package vn.xnk.finance.ledger;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.finance.common.AuditableEntity;

/** Khoản thanh toán (data-model.md payment). direction IN (thu) hoặc OUT (chi); method MANUAL hoặc RECON_FILE. */
@Entity
@Table(name = "payment")
public class Payment extends AuditableEntity {

    @Column(name = "direction", nullable = false, length = 3)
    private String direction;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal amount;

    @Column(name = "paid_at", nullable = false)
    private Instant paidAt;

    @Column(name = "method", nullable = false, length = 12)
    private String method;

    @Column(name = "reconciliation_file_id")
    private UUID reconciliationFileId;

    protected Payment() {
    }

    public Payment(UUID id, UUID actorId, String direction, UUID partnerId, UUID branchId, String currency,
            BigDecimal amount, Instant paidAt, String method, UUID reconciliationFileId) {
        super(id, actorId);
        this.direction = direction;
        this.partnerId = partnerId;
        this.branchId = branchId;
        this.currency = currency;
        this.amount = amount;
        this.paidAt = paidAt;
        this.method = method;
        this.reconciliationFileId = reconciliationFileId;
    }

    public String getDirection() {
        return direction;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public Instant getPaidAt() {
        return paidAt;
    }

    public String getMethod() {
        return method;
    }

    public UUID getReconciliationFileId() {
        return reconciliationFileId;
    }
}
