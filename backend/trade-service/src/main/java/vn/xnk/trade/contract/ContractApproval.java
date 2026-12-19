package vn.xnk.trade.contract;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.time.Instant;
import java.util.UUID;
import vn.xnk.trade.common.BaseEntity;

/**
 * Một lần nộp hợp đồng để duyệt (data-model.md mục 2). {@code thresholdSnapshot} và {@code requiredRole} được chụp
 * lúc nộp, nên kết quả không đổi khi ngưỡng đổi sau (FR-007). {@code requiredRole} rỗng nghĩa là không cần Giám đốc.
 */
@Entity
@Table(name = "contract_approval")
public class ContractApproval extends BaseEntity {

    @Column(name = "contract_id", nullable = false)
    private UUID contractId;

    @Column(name = "submission_no", nullable = false)
    private int submissionNo;

    @Column(name = "required_role", length = 30)
    private String requiredRole;

    @Column(name = "threshold_snapshot")
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal thresholdSnapshot;

    @Column(name = "decided_by")
    private UUID decidedBy;

    @Enumerated(EnumType.STRING)
    @Column(name = "decision", length = 10)
    private ApprovalDecision decision;

    @Column(name = "decided_at")
    private Instant decidedAt;

    protected ContractApproval() {
    }

    public ContractApproval(UUID id, UUID contractId, int submissionNo, String requiredRole,
            BigDecimal thresholdSnapshot) {
        super(id);
        this.contractId = contractId;
        this.submissionNo = submissionNo;
        this.requiredRole = requiredRole;
        this.thresholdSnapshot = thresholdSnapshot;
    }

    public void decide(ApprovalDecision outcome, UUID userId, Instant at) {
        this.decision = outcome;
        this.decidedBy = userId;
        this.decidedAt = at;
    }

    public boolean isPending() {
        return decision == null;
    }

    public UUID getContractId() {
        return contractId;
    }

    public int getSubmissionNo() {
        return submissionNo;
    }

    public String getRequiredRole() {
        return requiredRole;
    }

    public BigDecimal getThresholdSnapshot() {
        return thresholdSnapshot;
    }

    public UUID getDecidedBy() {
        return decidedBy;
    }

    public ApprovalDecision getDecision() {
        return decision;
    }

    public Instant getDecidedAt() {
        return decidedAt;
    }
}
