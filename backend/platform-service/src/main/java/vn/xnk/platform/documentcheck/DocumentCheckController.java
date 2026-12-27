package vn.xnk.platform.documentcheck;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.Realm;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.documentcheck.DocumentCheckStore.View;

/** AI đối chiếu chứng từ với đơn hàng (openapi nhóm document-checks); chỉ nhân viên nội bộ, kết quả chỉ tham khảo. */
@RestController
@RequestMapping(DocumentCheckController.PATH)
public class DocumentCheckController {

    static final String PATH = "/api/platform/v1/document-checks";
    private static final String BEARER_PREFIX = "Bearer ";

    private final DocumentCheckService service;
    private final AccessContextResolver resolver;

    public DocumentCheckController(DocumentCheckService service, AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    /** @param provider {@code claude} hoặc {@code gemini}; bỏ trống dùng mặc định của trợ lý */
    public record CheckRequest(UUID documentId, String provider) {
    }

    public record Status(boolean enabled) {
    }

    @GetMapping
    @RequiresPermission("document:read")
    @Operation(operationId = "listDocumentChecks")
    public List<View> list(@RequestParam("documentId") UUID documentId, HttpServletRequest http) {
        AccessContext ctx = requireInternal();
        return service.history(ctx, token(http), documentId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresPermission("document:download")
    @Operation(operationId = "runDocumentCheck")
    public View run(@RequestBody CheckRequest request, HttpServletRequest http) {
        AccessContext ctx = requireInternal();
        return service.run(ctx, token(http), request.documentId(), request.provider());
    }

    @GetMapping("/status")
    @RequiresPermission("document:read")
    @Operation(operationId = "getDocumentCheckStatus")
    public Status status() {
        requireInternal();
        return new Status(service.enabled());
    }

    private static String token(HttpServletRequest http) {
        String header = http.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED, "Thiếu mã truy cập");
        }
        return header.substring(BEARER_PREFIX.length());
    }

    private AccessContext requireInternal() {
        AccessContext ctx = resolver.current();
        if (ctx.realm() != Realm.INTERNAL) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Đối chiếu chứng từ chỉ dành cho nhân viên nội bộ");
        }
        return ctx;
    }
}
