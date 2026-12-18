package vn.xnk.trade.contract;

import static vn.xnk.trade.contract.ContractStatus.APPROVED;
import static vn.xnk.trade.contract.ContractStatus.CANCELLED;
import static vn.xnk.trade.contract.ContractStatus.CLOSED;
import static vn.xnk.trade.contract.ContractStatus.DRAFT;
import static vn.xnk.trade.contract.ContractStatus.PENDING_APPROVAL;

import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Máy trạng thái hợp đồng (data-model.md mục 2). Chuyển sai trả 409 {@code INVALID_STATE_TRANSITION}.
 *
 * <ul>
 *   <li>DRAFT → PENDING_APPROVAL (nộp); PENDING_APPROVAL → APPROVED (duyệt); PENDING_APPROVAL → DRAFT (từ chối).</li>
 *   <li>DRAFT hoặc PENDING_APPROVAL → CANCELLED (hủy); APPROVED → CLOSED (đóng).</li>
 *   <li>Sửa hợp đồng APPROVED có thay đổi giá trị, đối tác, đồng tiền hoặc hướng đưa về PENDING_APPROVAL (spec, biên).</li>
 * </ul>
 */
public final class ContractStateMachine {

    private ContractStateMachine() {
    }

    public static ContractStatus submit(ContractStatus from) {
        return move(from, DRAFT, PENDING_APPROVAL);
    }

    public static ContractStatus approve(ContractStatus from) {
        return move(from, PENDING_APPROVAL, APPROVED);
    }

    public static ContractStatus reject(ContractStatus from) {
        return move(from, PENDING_APPROVAL, DRAFT);
    }

    public static ContractStatus cancel(ContractStatus from) {
        if (from == DRAFT || from == PENDING_APPROVAL) {
            return CANCELLED;
        }
        throw invalid(from, CANCELLED);
    }

    public static ContractStatus close(ContractStatus from) {
        return move(from, APPROVED, CLOSED);
    }

    /**
     * Trạng thái sau khi người lập sửa. {@code approvalRelevantChange} là thay đổi giá trị, đối tác, đồng tiền hoặc
     * hướng giao dịch.
     */
    public static ContractStatus afterEdit(ContractStatus from, boolean approvalRelevantChange) {
        if (from == DRAFT) {
            return DRAFT;
        }
        if (from == APPROVED && approvalRelevantChange) {
            return PENDING_APPROVAL;
        }
        throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                "Không thể sửa hợp đồng ở trạng thái " + from
                        + (from == APPROVED ? " khi không đổi giá trị, đối tác hoặc đồng tiền" : ""));
    }

    private static ContractStatus move(ContractStatus from, ContractStatus expected, ContractStatus to) {
        if (from == expected) {
            return to;
        }
        throw invalid(from, to);
    }

    private static ApiException invalid(ContractStatus from, ContractStatus to) {
        return new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                "Không thể chuyển hợp đồng từ " + from + " sang " + to);
    }
}
