package vn.xnk.logistics.dashboard;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.logistics.dashboard.DocumentDashboardService.DocumentsByStatus;

/**
 * {@code GET /api/logistics/v1/dashboards/documents-by-status}. Tên phương thức khớp operationId
 * {@code getDocumentsByStatus} (kiểm bởi contract test).
 */
@RestController
@RequestMapping("/api/logistics/v1/dashboards")
public class DocumentDashboardController {

    private final DocumentDashboardService service;
    private final AccessContextResolver resolver;

    public DocumentDashboardController(DocumentDashboardService service, AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    @GetMapping("/documents-by-status")
    @RequiresPermission("document:read")
    public DocumentsByStatus getDocumentsByStatus() {
        return service.byStatus(resolver.current());
    }
}
