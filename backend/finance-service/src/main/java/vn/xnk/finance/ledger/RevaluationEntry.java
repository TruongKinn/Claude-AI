package vn.xnk.finance.ledger;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Chênh lệch đánh giá lại của một khoản công nợ trong một lần chạy (FR-023). Truy vết bằng hai tỷ giá cũ và mới.
 * Khóa (run_date, account_item_id) chống ghi trùng khi chạy lại trong cùng ngày.
 */
@Entity
@Table(name = "revaluation_entry")
public class RevaluationEntry {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "run_date", nullable = false)
    private LocalDate runDate;

    @Column(name = "account_item_id", nullable = false)
    private UUID accountItemId;

    @Column(name = "old_rate_id", nullable = false)
    private UUID oldRateId;

    @Column(name = "new_rate_id", nullable = false)
    private UUID newRateId;

    @Column(name = "diff_base_amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal diffBaseAmount;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected RevaluationEntry() {
    }

    public RevaluationEntry(UUID id, LocalDate runDate, UUID accountItemId, UUID oldRateId, UUID newRateId,
            BigDecimal diffBaseAmount, UUID partnerId, UUID branchId, String currency) {
        this.id = id;
        this.runDate = runDate;
        this.accountItemId = accountItemId;
        this.oldRateId = oldRateId;
        this.newRateId = newRateId;
        this.diffBaseAmount = diffBaseAmount;
        this.partnerId = partnerId;
        this.branchId = branchId;
        this.currency = currency;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public LocalDate getRunDate() {
        return runDate;
    }

    public UUID getAccountItemId() {
        return accountItemId;
    }

    public UUID getOldRateId() {
        return oldRateId;
    }

    public UUID getNewRateId() {
        return newRateId;
    }

    public BigDecimal getDiffBaseAmount() {
        return diffBaseAmount;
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
}
