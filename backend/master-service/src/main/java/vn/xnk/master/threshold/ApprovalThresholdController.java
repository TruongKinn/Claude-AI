package vn.xnk.master.threshold;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.master.threshold.ThresholdDtos.ThresholdView;
import vn.xnk.master.threshold.ThresholdDtos.ThresholdWrite;

/** Ngưỡng duyệt hợp đồng (master-service.yaml, /approval-thresholds, tag tax). */
@Validated
@RestController
@RequestMapping("/api/master/v1/approval-thresholds")
public class ApprovalThresholdController {

    private final ApprovalThresholdService thresholds;

    public ApprovalThresholdController(ApprovalThresholdService thresholds) {
        this.thresholds = thresholds;
    }

    @GetMapping
    @RequiresPermission("contract:read")
    public List<ThresholdView> listApprovalThresholds() {
        return thresholds.list();
    }

    @PutMapping
    @RequiresPermission("user:manage")
    public ThresholdView setApprovalThreshold(@Valid @RequestBody ThresholdWrite body) {
        return thresholds.set(body);
    }
}
