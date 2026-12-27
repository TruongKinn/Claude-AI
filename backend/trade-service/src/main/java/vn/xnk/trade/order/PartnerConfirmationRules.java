package vn.xnk.trade.order;

import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Quy tắc phản hồi của đối tác (thiết kế F4): đơn phải APPROVED hoặc IN_FULFILLMENT; PENDING và CHANGE_REQUESTED đi
 * được sang cả hai quyết định; CONFIRMED là cuối (409). Yêu cầu sửa bắt buộc có ghi chú (422).
 */
public final class PartnerConfirmationRules {

    private PartnerConfirmationRules() {
    }

    public static PartnerConfirmation respond(OrderStatus order, PartnerConfirmation current,
            PartnerDecision decision, String note) {
        if (order != OrderStatus.APPROVED && order != OrderStatus.IN_FULFILLMENT) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Chỉ phản hồi được đơn đã duyệt hoặc đang giao, hiện tại: " + order);
        }
        if (current == PartnerConfirmation.CONFIRMED) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Đơn đã được đối tác xác nhận");
        }
        if (decision == PartnerDecision.CONFIRMED) {
            return PartnerConfirmation.CONFIRMED;
        }
        if (note == null || note.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("note", "Yêu cầu sửa phải có ghi chú");
        }
        return PartnerConfirmation.CHANGE_REQUESTED;
    }
}
