package vn.xnk.logistics.dashboard;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.logistics.dashboard.ShipmentDashboardService.ShipmentsInFlight;

/**
 * {@code GET /api/logistics/v1/dashboards/shipments-in-flight}. Tên phương thức khớp operationId
 * {@code getShipmentsInFlight} (kiểm bởi contract test).
 */
@RestController
@RequestMapping("/api/logistics/v1/dashboards")
public class ShipmentDashboardController {

    private final ShipmentDashboardService service;
    private final AccessContextResolver resolver;

    public ShipmentDashboardController(ShipmentDashboardService service, AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    @GetMapping("/shipments-in-flight")
    @RequiresPermission("shipment:read")
    public ShipmentsInFlight getShipmentsInFlight() {
        return service.inFlight(resolver.current());
    }
}
