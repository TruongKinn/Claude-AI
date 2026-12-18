package vn.xnk.trade.importer;

import io.swagger.v3.oas.annotations.Operation;
import java.io.IOException;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.trade.importer.OrderImportService.ErrorView;
import vn.xnk.trade.importer.OrderImportService.JobView;
import vn.xnk.trade.importer.OrderImportService.Registration;

/**
 * Nhập đơn hàng loạt (contracts/openapi/trade-service.yaml, tag order-imports). Job chỉ hiển thị cho người tạo; ngoài
 * người tạo thì coi như không tồn tại (404). Idempotency-Key bắt buộc do bộ lọc xnk-common kiểm tra.
 */
@RestController
@RequestMapping("/api/trade/v1/order-imports")
public class OrderImportController {

    private final OrderImportService imports;
    private final AccessContextResolver resolver;

    public OrderImportController(OrderImportService imports, AccessContextResolver resolver) {
        this.imports = imports;
        this.resolver = resolver;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @RequiresPermission("order:import")
    @Operation(operationId = "startOrderImport")
    public ResponseEntity<JobView> start(@RequestParam("file") MultipartFile file) throws IOException {
        AccessContext ctx = resolver.current();
        Registration registration = imports.submit(ctx.keycloakSub(), file.getBytes(), file.getOriginalFilename());
        JobView job = imports.get(ctx.keycloakSub(), registration.jobId());
        HttpStatus status = registration.created() ? HttpStatus.ACCEPTED : HttpStatus.OK;
        return ResponseEntity.status(status)
                .location(URI.create("/api/trade/v1/order-imports/" + job.id()))
                .body(job);
    }

    @GetMapping
    @RequiresPermission("order:import")
    @Operation(operationId = "listOrderImports")
    public CursorPage<JobView> list(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor) {
        AccessContext ctx = resolver.current();
        return imports.list(ctx.keycloakSub(), CursorPage.normalizeLimit(limit), cursor);
    }

    @GetMapping("/{id}")
    @RequiresPermission("order:import")
    @Operation(operationId = "getOrderImport")
    public JobView get(@PathVariable UUID id) {
        return imports.get(resolver.current().keycloakSub(), id);
    }

    @GetMapping("/{id}/errors")
    @RequiresPermission("order:import")
    @Operation(operationId = "listOrderImportErrors")
    public OffsetPage<ErrorView> errors(@PathVariable UUID id, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return imports.errors(resolver.current().keycloakSub(), id, page, size);
    }
}
