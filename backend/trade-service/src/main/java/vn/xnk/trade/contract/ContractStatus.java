package vn.xnk.trade.contract;

/**
 * Trạng thái hợp đồng (data-model.md mục 2). {@code REJECTED} có trong contracts/openapi nhưng máy trạng thái đưa hợp
 * đồng bị từ chối về {@code DRAFT} để người lập sửa và nộp lại.
 */
public enum ContractStatus {
    DRAFT,
    PENDING_APPROVAL,
    APPROVED,
    REJECTED,
    CANCELLED,
    CLOSED
}
