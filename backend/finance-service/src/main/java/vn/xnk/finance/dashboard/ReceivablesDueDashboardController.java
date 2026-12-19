package vn.xnk.finance.dashboard;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.finance.dashboard.ReceivablesDueDashboardService.ReceivablesDue;

/**
 * {@code GET /api/finance/v1/dashboards/receivables-due}. Tên phương thức khớp operationId
 * {@code getReceivablesDue} (kiểm bởi contract test).
 */
@RestController
@RequestMapping("/api/finance/v1/dashboards")
public class ReceivablesDueDashboardController {

    private final ReceivablesDueDashboardService service;
    private final AccessContextResolver resolver;

    public ReceivablesDueDashboardController(ReceivablesDueDashboardService service,
            AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    @GetMapping("/receivables-due")
    @RequiresPermission("finance:view")
    public ReceivablesDue getReceivablesDue() {
        return service.receivablesDue(resolver.current());
    }
}
