package vn.xnk.platform.dashboard;

import io.swagger.v3.oas.annotations.Operation;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.platform.dashboard.DashboardService.DashboardSummary;

/** {@code GET /api/platform/v1/dashboards/summary} (operationId {@code getDashboardSummary}). */
@RestController
@RequestMapping("/api/platform/v1")
public class DashboardController {

    private final DashboardService service;
    private final AccessContextResolver resolver;

    public DashboardController(DashboardService service, AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    @GetMapping("/dashboards/summary")
    @RequiresPermission("report:view")
    @Operation(operationId = "getDashboardSummary")
    public DashboardSummary summary() {
        return service.summary(resolver.current());
    }
}
