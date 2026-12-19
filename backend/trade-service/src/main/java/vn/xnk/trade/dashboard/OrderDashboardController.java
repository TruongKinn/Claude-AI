package vn.xnk.trade.dashboard;

import io.swagger.v3.oas.annotations.Operation;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.trade.dashboard.OrderDashboardService.OrdersByStatus;

/** {@code GET /api/trade/v1/dashboards/orders-by-status} (operationId {@code getOrdersByStatus}). */
@RestController
@RequestMapping("/api/trade/v1/dashboards")
public class OrderDashboardController {

    private final OrderDashboardService service;
    private final AccessContextResolver resolver;

    public OrderDashboardController(OrderDashboardService service, AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    @GetMapping("/orders-by-status")
    @RequiresPermission("order:read")
    @Operation(operationId = "getOrdersByStatus")
    public OrdersByStatus ordersByStatus() {
        return service.ordersByStatus(resolver.current());
    }
}
