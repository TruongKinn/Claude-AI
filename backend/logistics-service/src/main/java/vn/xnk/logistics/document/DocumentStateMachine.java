package vn.xnk.logistics.document;

import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Máy trạng thái chứng từ (data-model.md mục 3). Thuần logic: không đọc cơ sở dữ liệu.
 * <pre>
 * DRAFT --submit--&gt; SUBMITTED --approve--&gt; APPROVED --supersede--&gt; SUPERSEDED
 *   ^                    |
 *   +-- reject(reason) --+  (REJECTED --submit--&gt; SUBMITTED, tăng current_version)
 * </pre>
 */
public final class DocumentStateMachine {

    public enum Action {
        SUBMIT,
        APPROVE,
        REJECT,
        SUPERSEDE
    }

    private DocumentStateMachine() {
    }

    /**
     * Trạng thái sau khi thực hiện {@code action}. Ném {@link ErrorCode#INVALID_STATE_TRANSITION} nếu không hợp lệ,
     * và {@link ErrorCode#VALIDATION_ERROR} nếu từ chối mà thiếu lý do.
     */
    public static DocumentStatus next(DocumentStatus from, Action action, String reason) {
        DocumentStatus to = target(from, action);
        if (to == null) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Không thể thực hiện " + action + " khi chứng từ đang " + from);
        }
        if (action == Action.REJECT && (reason == null || reason.isBlank())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("reason", "Bắt buộc nhập lý do từ chối");
        }
        return to;
    }

    /** Chỉ sửa và tải tệp khi chứng từ ở DRAFT hoặc REJECTED (logistics-service.yaml, PATCH /documents/{id}). */
    public static boolean isEditable(DocumentStatus status) {
        return status == DocumentStatus.DRAFT || status == DocumentStatus.REJECTED;
    }

    private static DocumentStatus target(DocumentStatus from, Action action) {
        return switch (action) {
            case SUBMIT -> from == DocumentStatus.DRAFT || from == DocumentStatus.REJECTED
                    ? DocumentStatus.SUBMITTED : null;
            case APPROVE -> from == DocumentStatus.SUBMITTED ? DocumentStatus.APPROVED : null;
            case REJECT -> from == DocumentStatus.SUBMITTED ? DocumentStatus.REJECTED : null;
            case SUPERSEDE -> from == DocumentStatus.APPROVED ? DocumentStatus.SUPERSEDED : null;
        };
    }
}
