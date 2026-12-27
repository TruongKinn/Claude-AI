package vn.xnk.trade.order;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.net.URI;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.trade.common.Direction;
import vn.xnk.trade.order.OrderDtos.CancelRequest;
import vn.xnk.trade.order.OrderDtos.OrderView;
import vn.xnk.trade.order.OrderDtos.OrderWrite;
import vn.xnk.trade.order.OrderDtos.PartnerConfirmationWrite;
import vn.xnk.trade.order.OrderDtos.RejectRequest;
import vn.xnk.trade.order.OrderService.OrderFilter;

/** Đơn hàng (contracts/openapi/trade-service.yaml). Idempotency-Key do bộ lọc xnk-common kiểm tra. */
@RestController
@RequestMapping("/api/trade/v1/orders")
public class OrderController {

    private final OrderService orders;
    private final AccessContextResolver resolver;

    public OrderController(OrderService orders, AccessContextResolver resolver) {
        this.orders = orders;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("order:read")
    @Operation(operationId = "listOrders")
    public CursorPage<OrderView> list(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) OrderStatus status,
            @RequestParam(required = false) UUID contractId,
            @RequestParam(required = false) UUID branchId,
            @RequestParam(required = false) UUID partnerId,
            @RequestParam(required = false) Direction direction,
            @RequestParam(required = false) LocalDate orderDateFrom,
            @RequestParam(required = false) LocalDate orderDateTo) {
        return orders.list(resolver.current(),
                new OrderFilter(status, contractId, branchId, partnerId, direction, orderDateFrom, orderDateTo),
                cursor, vn.xnk.common.web.CursorPage.normalizeLimit(limit));
    }

    @PostMapping
    @RequiresPermission("order:create")
    @Operation(operationId = "createOrder")
    public ResponseEntity<OrderView> create(@Valid @RequestBody OrderWrite body) {
        UUID id = Ids.newUuidV7();
        OrderView created = orders.create(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/trade/v1/orders/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @GetMapping("/{id}")
    @RequiresPermission("order:read")
    @Operation(operationId = "getOrder")
    public ResponseEntity<OrderView> get(@PathVariable UUID id) {
        OrderView view = orders.get(resolver.current(), id);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PatchMapping("/{id}")
    @RequiresPermission("order:update")
    @Operation(operationId = "updateOrder")
    public ResponseEntity<OrderView> update(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody OrderWrite body) {
        OrderView updated = orders.update(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }

    @PostMapping("/{id}/submit")
    @RequiresPermission("order:submit")
    @Operation(operationId = "submitOrder")
    public ResponseEntity<OrderView> submit(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        OrderView view = orders.submit(resolver.current(), id, ETagSupport.requireVersion(ifMatch));
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PostMapping("/{id}/approve")
    @RequiresPermission("order:approve")
    @Operation(operationId = "approveOrder")
    public ResponseEntity<OrderView> approve(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        OrderView view = orders.approve(resolver.current(), id, ETagSupport.requireVersion(ifMatch));
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PostMapping("/{id}/reject")
    @RequiresPermission("order:approve")
    @Operation(operationId = "rejectOrder")
    public ResponseEntity<OrderView> reject(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody RejectRequest body) {
        OrderView view = orders.reject(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body.reason());
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    /** Chỉ đối tác gọi; không dùng If-Match vì trạng thái phản hồi tự chặn trả lời hai lần (khóa dòng ở service). */
    @PostMapping("/{id}/partner-confirmation")
    @RequiresPermission("order:confirm")
    @Operation(operationId = "confirmOrderByPartner")
    public ResponseEntity<OrderView> confirmByPartner(@PathVariable UUID id,
            @Valid @RequestBody PartnerConfirmationWrite body) {
        OrderView view = orders.confirmByPartner(resolver.current(), id, body.decision(), body.note());
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PostMapping("/{id}/cancel")
    @RequiresPermission("order:update")
    @Operation(operationId = "cancelOrder")
    public ResponseEntity<OrderView> cancel(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody(required = false) CancelRequest body) {
        String reason = body == null ? null : body.reason();
        OrderView view = orders.cancel(resolver.current(), id, ETagSupport.requireVersion(ifMatch), reason);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }
}
