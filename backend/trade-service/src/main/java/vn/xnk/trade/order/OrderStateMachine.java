package vn.xnk.trade.order;

import static vn.xnk.trade.order.OrderStatus.APPROVED;
import static vn.xnk.trade.order.OrderStatus.CANCELLED;
import static vn.xnk.trade.order.OrderStatus.COMPLETED;
import static vn.xnk.trade.order.OrderStatus.DRAFT;
import static vn.xnk.trade.order.OrderStatus.IN_FULFILLMENT;
import static vn.xnk.trade.order.OrderStatus.REJECTED;
import static vn.xnk.trade.order.OrderStatus.SUBMITTED;

import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Máy trạng thái đơn hàng (data-model.md mục 2). {@code IN_FULFILLMENT} và {@code COMPLETED} do sự kiện
 * {@code shipment.status_changed} kích hoạt. Chuyển sai trả 409 {@code INVALID_STATE_TRANSITION}.
 */
public final class OrderStateMachine {

    private OrderStateMachine() {
    }

    public static OrderStatus submit(OrderStatus from) {
        return move(from, DRAFT, SUBMITTED);
    }

    public static OrderStatus approve(OrderStatus from) {
        return move(from, SUBMITTED, APPROVED);
    }

    public static OrderStatus reject(OrderStatus from) {
        return move(from, SUBMITTED, REJECTED);
    }

    public static OrderStatus cancel(OrderStatus from) {
        if (from == DRAFT || from == SUBMITTED || from == APPROVED) {
            return CANCELLED;
        }
        throw invalid(from, CANCELLED);
    }

    public static OrderStatus startFulfilment(OrderStatus from) {
        return move(from, APPROVED, IN_FULFILLMENT);
    }

    public static OrderStatus complete(OrderStatus from) {
        return move(from, IN_FULFILLMENT, COMPLETED);
    }

    /** Đơn nháp và đơn bị từ chối được sửa; sửa xong thì về DRAFT để nộp lại. */
    public static OrderStatus afterEdit(OrderStatus from) {
        if (from == DRAFT || from == REJECTED) {
            return DRAFT;
        }
        throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                "Chỉ sửa được đơn ở trạng thái DRAFT hoặc REJECTED, hiện tại: " + from);
    }

    private static OrderStatus move(OrderStatus from, OrderStatus expected, OrderStatus to) {
        if (from == expected) {
            return to;
        }
        throw invalid(from, to);
    }

    private static ApiException invalid(OrderStatus from, OrderStatus to) {
        return new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                "Không thể chuyển đơn từ " + from + " sang " + to);
    }
}
