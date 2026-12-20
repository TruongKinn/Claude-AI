package vn.xnk.trade.aiapproval;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.trade.aiapproval.AiApprovalDtos.BandView;
import vn.xnk.trade.aiapproval.AiApprovalDtos.BandWrite;
import vn.xnk.trade.aiapproval.AiApprovalDtos.BranchConfigView;
import vn.xnk.trade.aiapproval.AiApprovalDtos.ConfigWrite;
import vn.xnk.trade.aiapproval.AiApprovalDtos.DecisionView;
import vn.xnk.trade.aiapproval.AiApprovalDtos.Overview;
import vn.xnk.trade.aiapproval.AiApprovalDtos.RevokeRequest;
import vn.xnk.trade.order.OrderDtos.OrderView;

/**
 * API quản lý AI tự duyệt (docs/superpowers/specs/2026-12-20-ai-auto-approve-design.md). Không có endpoint nào ở
 * đây khiến AI duyệt đơn; việc duyệt chỉ do {@link AiAutoApprovalJob} thực hiện. Xem dùng {@code ai_approval:read},
 * sửa cấu hình và hủy duyệt dùng {@code ai_approval:manage} (chỉ Giám đốc XNK).
 */
@RestController
@RequestMapping("/api/trade/v1/ai-approval")
public class AiApprovalController {

    private final AiApprovalAdminService admin;
    private final AccessContextResolver resolver;

    public AiApprovalController(AiApprovalAdminService admin, AccessContextResolver resolver) {
        this.admin = admin;
        this.resolver = resolver;
    }

    @GetMapping("/overview")
    @RequiresPermission("ai_approval:read")
    @Operation(operationId = "getAiApprovalOverview")
    public Overview overview() {
        return admin.overview(resolver.current());
    }

    @GetMapping("/decisions")
    @RequiresPermission("ai_approval:read")
    @Operation(operationId = "listAiApprovalDecisions")
    public CursorPage<DecisionView> decisions(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor, @RequestParam(required = false) String outcome) {
        return admin.decisions(resolver.current(), outcome, cursor, CursorPage.normalizeLimit(limit));
    }

    @PutMapping("/branches/{branchId}/config")
    @RequiresPermission("ai_approval:manage")
    @Operation(operationId = "updateAiApprovalConfig")
    public BranchConfigView updateConfig(@PathVariable UUID branchId, @Valid @RequestBody ConfigWrite body) {
        AccessContext ctx = resolver.current();
        return admin.updateConfig(ctx, branchId, body, ctx.userId().toString());
    }

    @GetMapping("/price-bands")
    @RequiresPermission("ai_approval:read")
    @Operation(operationId = "listAiPriceBands")
    public CursorPage<BandView> bands(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor) {
        return admin.bands(cursor, CursorPage.normalizeLimit(limit));
    }

    @PutMapping("/price-bands")
    @RequiresPermission("ai_approval:manage")
    @Operation(operationId = "upsertAiPriceBand")
    public BandView upsertBand(@Valid @RequestBody BandWrite body) {
        AccessContext ctx = resolver.current();
        return admin.upsertBand(ctx, body.productId(), body, ctx.userId().toString());
    }

    @DeleteMapping("/price-bands/{productId}/{currency}")
    @RequiresPermission("ai_approval:manage")
    @Operation(operationId = "deleteAiPriceBand")
    public ResponseEntity<Void> deleteBand(@PathVariable UUID productId, @PathVariable String currency) {
        admin.deleteBand(resolver.current(), productId, currency);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/orders/{orderId}/revoke")
    @RequiresPermission("ai_approval:manage")
    @Operation(operationId = "revokeAiApproval")
    public ResponseEntity<OrderView> revoke(@PathVariable UUID orderId,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody RevokeRequest body) {
        OrderView view = admin.revoke(resolver.current(), orderId, ETagSupport.requireVersion(ifMatch), body.reason());
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }
}
