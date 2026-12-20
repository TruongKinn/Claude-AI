package vn.xnk.logistics.shipment;

import java.util.List;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Máy trạng thái lô hàng (data-model.md mục 3). Thuần logic: không đọc cơ sở dữ liệu.
 * Chỉ đi tiến đúng một bước; không nhảy cóc; {@code CANCELLED} chỉ từ PLANNED hoặc BOOKED (trước IN_TRANSIT).
 */
public final class ShipmentStateMachine {

    /** Thứ tự đi tiến; CANCELLED nằm ngoài chuỗi này. */
    private static final List<ShipmentStatus> FORWARD = List.of(
            ShipmentStatus.PLANNED,
            ShipmentStatus.BOOKED,
            ShipmentStatus.IN_TRANSIT,
            ShipmentStatus.ARRIVED,
            ShipmentStatus.CUSTOMS_CLEARANCE,
            ShipmentStatus.DELIVERED,
            ShipmentStatus.CLOSED);

    private ShipmentStateMachine() {
    }

    /**
     * Trạng thái sau khi chuyển từ {@code from} sang {@code to}. Ném {@link ErrorCode#INVALID_STATE_TRANSITION}
     * nếu không phải bước tiến kế tiếp hoặc hủy hợp lệ.
     */
    public static ShipmentStatus next(ShipmentStatus from, ShipmentStatus to) {
        if (to == ShipmentStatus.CANCELLED) {
            if (from == ShipmentStatus.PLANNED || from == ShipmentStatus.BOOKED) {
                return to;
            }
            throw invalid(from, to);
        }
        int index = FORWARD.indexOf(from);
        if (index < 0 || index == FORWARD.size() - 1 || to != FORWARD.get(index + 1)) {
            throw invalid(from, to);
        }
        return to;
    }

    /** Nhập kho chỉ cho lô hàng đã ARRIVED trở đi (FR-017). */
    public static boolean isReceivable(ShipmentStatus status) {
        int index = FORWARD.indexOf(status);
        return index >= FORWARD.indexOf(ShipmentStatus.ARRIVED);
    }

    /** Sửa thông tin vận chuyển chỉ khi lô hàng còn PLANNED hoặc BOOKED. */
    /** ETA sửa được từ PLANNED đến ARRIVED; sau khi đi chỉ ETA được đổi (xem ShipmentService.update). */
    public static boolean isEtaEditable(ShipmentStatus status) {
        return status == ShipmentStatus.PLANNED || status == ShipmentStatus.BOOKED
                || status == ShipmentStatus.IN_TRANSIT || status == ShipmentStatus.ARRIVED;
    }

    public static boolean isDetailsEditable(ShipmentStatus status) {
        return status == ShipmentStatus.PLANNED || status == ShipmentStatus.BOOKED;
    }

    /** Container chỉ thay đổi khi lô hàng chưa đóng và chưa hủy. */
    public static boolean isContainerEditable(ShipmentStatus status) {
        return status != ShipmentStatus.CLOSED && status != ShipmentStatus.CANCELLED;
    }

    private static ApiException invalid(ShipmentStatus from, ShipmentStatus to) {
        return new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                "Không thể chuyển lô hàng từ " + from + " sang " + to);
    }
}
