package vn.xnk.master.threshold;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.master.identity.InternalCallerGuard;
import vn.xnk.master.identity.ServiceAccountOnly;
import vn.xnk.master.threshold.ThresholdDtos.ThresholdView;

/**
 * {@code GET /internal/approval-thresholds}: ngưỡng duyệt cho các service khác khi không có người dùng đang thao tác
 * (ví dụ job AI tự duyệt của trade-service). Không mở ra ngoài Nginx; chỉ token dịch vụ nội bộ.
 * Cùng dữ liệu với {@code /api/master/v1/approval-thresholds}, nhưng không đòi quyền {@code contract:read}.
 */
@RestController
@RequestMapping("/internal/approval-thresholds")
public class InternalApprovalThresholdController {

    private final ApprovalThresholdService thresholds;
    private final InternalCallerGuard guard;

    public InternalApprovalThresholdController(ApprovalThresholdService thresholds, InternalCallerGuard guard) {
        this.thresholds = thresholds;
        this.guard = guard;
    }

    @GetMapping
    @ServiceAccountOnly
    public List<ThresholdView> listApprovalThresholdsForServices() {
        guard.requireServiceCaller();
        return thresholds.list();
    }
}
