package vn.xnk.trade.lc;

import static vn.xnk.trade.lc.LcStatus.ACCEPTED;
import static vn.xnk.trade.lc.LcStatus.CANCELLED;
import static vn.xnk.trade.lc.LcStatus.DISCREPANT;
import static vn.xnk.trade.lc.LcStatus.DRAFT;
import static vn.xnk.trade.lc.LcStatus.ISSUED;
import static vn.xnk.trade.lc.LcStatus.PAID;
import static vn.xnk.trade.lc.LcStatus.PRESENTED;

import java.util.Map;
import java.util.Set;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Máy trạng thái L/C (thiết kế F6). Chuyển sai trả 409 {@code INVALID_STATE_TRANSITION}.
 *
 * <ul>
 *   <li>DRAFT → ISSUED → PRESENTED → ACCEPTED → PAID.</li>
 *   <li>PRESENTED → DISCREPANT → PRESENTED (chứng từ có sai biệt, xuất trình lại).</li>
 *   <li>DRAFT hoặc ISSUED → CANCELLED. Sửa nội dung chỉ ở DRAFT và ISSUED (tu chỉnh).</li>
 * </ul>
 */
public final class LcStateMachine {

    private static final Map<LcStatus, Set<LcStatus>> NEXT = Map.of(
            DRAFT, Set.of(ISSUED, CANCELLED),
            ISSUED, Set.of(PRESENTED, CANCELLED),
            PRESENTED, Set.of(ACCEPTED, DISCREPANT),
            DISCREPANT, Set.of(PRESENTED),
            ACCEPTED, Set.of(PAID),
            PAID, Set.of(),
            CANCELLED, Set.of());

    private LcStateMachine() {
    }

    /** Kiểm tra bước chuyển; DISCREPANT và CANCELLED bắt buộc có ghi chú (422). */
    public static LcStatus move(LcStatus from, LcStatus to, String note) {
        if (!NEXT.get(from).contains(to)) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Không thể chuyển L/C từ " + from + " sang " + to);
        }
        if ((to == DISCREPANT || to == CANCELLED) && (note == null || note.isBlank())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("note", "Phải có ghi chú khi chuyển sang " + to);
        }
        return to;
    }

    public static void requireEditable(LcStatus status) {
        if (status != DRAFT && status != ISSUED) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Chỉ sửa được L/C ở trạng thái DRAFT hoặc ISSUED, hiện tại: " + status);
        }
    }
}
