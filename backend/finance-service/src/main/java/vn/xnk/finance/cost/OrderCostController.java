package vn.xnk.finance.cost;

import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.CursorPage;
import vn.xnk.finance.cost.OrderCostDtos.LandedCostView;
import vn.xnk.finance.cost.OrderCostDtos.OrderCostView;
import vn.xnk.finance.cost.OrderCostDtos.OrderCostWrite;
import vn.xnk.finance.cost.OrderCostDtos.OrderProfitView;
import vn.xnk.finance.cost.OrderCostDtos.VoidRequest;

/** Chi phí, giá vốn và lãi/lỗ của đơn (finance-service.yaml, order-costs). Ghi chi phí cần Idempotency-Key. */
@RestController
@RequestMapping("/api/finance/v1")
public class OrderCostController {

    private final OrderCostService costs;
    private final OrderMarginService margins;
    private final AccessContextResolver resolver;

    public OrderCostController(OrderCostService costs, OrderMarginService margins, AccessContextResolver resolver) {
        this.costs = costs;
        this.margins = margins;
        this.resolver = resolver;
    }

    @GetMapping("/orders/{id}/costs")
    @RequiresPermission("finance:view")
    public List<OrderCostView> listOrderCosts(@PathVariable UUID id) {
        return costs.list(resolver.current(), id);
    }

    @PostMapping("/orders/{id}/costs")
    @RequiresPermission("payment:record")
    @ResponseStatus(HttpStatus.CREATED)
    public OrderCostView createOrderCost(@PathVariable UUID id, @Valid @RequestBody OrderCostWrite body) {
        return costs.create(resolver.current(), Ids.newUuidV7(), id, body);
    }

    @PostMapping("/orders/{id}/costs/{costId}/void")
    @RequiresPermission("payment:record")
    public OrderCostView voidOrderCost(@PathVariable UUID id, @PathVariable UUID costId,
            @Valid @RequestBody VoidRequest body) {
        return costs.voidCost(resolver.current(), costId, id, body.reason().trim());
    }

    @GetMapping("/orders/{id}/landed-cost")
    @RequiresPermission("finance:view")
    public LandedCostView getOrderLandedCost(@PathVariable UUID id) {
        return margins.landedCost(resolver.current(), id);
    }

    @GetMapping("/orders/{id}/profit")
    @RequiresPermission("finance:view")
    public OrderProfitView getOrderProfit(@PathVariable UUID id) {
        return margins.profit(resolver.current(), id);
    }

    @GetMapping("/order-profits")
    @RequiresPermission("finance:view")
    public CursorPage<OrderProfitView> listOrderProfits(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) UUID partnerId,
            @RequestParam(required = false) UUID branchId) {
        return margins.profits(resolver.current(), new OrderMarginService.ProfitFilter(from, to, partnerId, branchId),
                cursor, CursorPage.normalizeLimit(limit));
    }
}
