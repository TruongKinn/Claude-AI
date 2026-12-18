package vn.xnk.trade.contract;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Quy tắc duyệt hợp đồng (FR-003, FR-007, FR-012).
 *
 * <ul>
 *   <li>Ngưỡng: giá trị từ ngưỡng hiệu lực trở lên cần {@code GIAM_DOC_XNK}. Không có ngưỡng cho đồng tiền thì mặc
 *       định cần Giám đốc (an toàn).</li>
 *   <li>{@code user_limit}: giá trị vượt giới hạn của người lập bị từ chối (422).</li>
 *   <li>Người nộp không được tự duyệt (403).</li>
 * </ul>
 */
@Component
public class ApprovalPolicy {

    public static final String DIRECTOR_ROLE = "GIAM_DOC_XNK";

    /**
     * Quyền duyệt hợp đồng. AccessContext của xnk-common chưa mang role, nên kiểm vai trò Giám đốc bằng quyền này:
     * ma trận chỉ gán {@code contract:approve} cho {@code GIAM_DOC_XNK} (permissions.md mục 3).
     */
    static final String APPROVER_PERMISSION = "contract:approve";

    /** Ngưỡng đã chụp và vai trò yêu cầu ({@code null} nếu không cần Giám đốc). */
    public record Decision(BigDecimal thresholdSnapshot, String requiredRole) {
    }

    private final ApprovalThresholdClient thresholds;

    public ApprovalPolicy(ApprovalThresholdClient thresholds) {
        this.thresholds = thresholds;
    }

    public Decision evaluateSubmission(String currency, BigDecimal totalValue, LocalDate day) {
        Optional<BigDecimal> threshold;
        try {
            threshold = thresholds.effectiveThreshold(currency, day);
        } catch (RuntimeException ex) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE,
                    "Không lấy được ngưỡng duyệt từ master-service, vui lòng thử lại");
        }
        if (threshold.isEmpty()) {
            return new Decision(null, DIRECTOR_ROLE);
        }
        boolean needsDirector = totalValue.compareTo(threshold.get()) >= 0;
        return new Decision(threshold.get(), needsDirector ? DIRECTOR_ROLE : null);
    }

    public void enforceUserLimit(AccessContext ctx, String currency, BigDecimal totalValue) {
        BigDecimal limit = ctx.valueLimits().get(currency);
        if (limit != null && totalValue.compareTo(limit) > 0) {
            throw new ApiException(ErrorCode.SCOPE_VALUE_LIMIT_EXCEEDED,
                    "Giá trị vượt giới hạn " + limit.toPlainString() + " " + currency + " của người dùng")
                    .withFieldError("totalValue", "Vượt giới hạn giá trị hợp đồng");
        }
    }

    public void enforceApprover(AccessContext approver, UUID submittedBy, String requiredRole) {
        if (submittedBy != null && submittedBy.equals(approver.userId())) {
            throw new ApiException(ErrorCode.SELF_APPROVAL_FORBIDDEN, "Người nộp không được tự duyệt");
        }
        if (requiredRole != null && !approver.hasPermission(APPROVER_PERMISSION)) {
            throw new ApiException(ErrorCode.APPROVAL_ROLE_REQUIRED, "Cần vai trò " + requiredRole + " để duyệt");
        }
    }
}
