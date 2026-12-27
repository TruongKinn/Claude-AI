package vn.xnk.finance.cost;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.util.CurrencyScale;
import vn.xnk.common.util.Money;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.finance.cost.OrderCostDtos.OrderCostView;
import vn.xnk.finance.cost.OrderCostDtos.OrderCostWrite;
import vn.xnk.finance.ledger.CurrencyConverter;
import vn.xnk.finance.rate.ExchangeRate;
import vn.xnk.finance.rate.ExchangeRateService;
import vn.xnk.finance.ref.RefOrder;
import vn.xnk.finance.ref.RefOrderRepository;

/** Chi phí của đơn (thiết kế F3): ghi, liệt kê, hủy. Phạm vi luôn kiểm trên đơn; ngoài phạm vi trả 404. */
@Service
public class OrderCostService {

    static final int MAX_COSTS_PER_ORDER = 200;
    private static final String BASE = "VND";

    private final OrderCostRepository costs;
    private final RefOrderRepository orders;
    private final ExchangeRateService rates;

    public OrderCostService(OrderCostRepository costs, RefOrderRepository orders, ExchangeRateService rates) {
        this.costs = costs;
        this.orders = orders;
        this.rates = rates;
    }

    @Transactional(readOnly = true)
    public List<OrderCostView> list(AccessContext ctx, UUID orderId) {
        requireOrder(ctx, orderId);
        return costs.findTop200ByOrderIdOrderByCreatedAtDescIdDesc(orderId).stream().map(OrderCostView::of).toList();
    }

    @Transactional
    @Audited(action = "order_cost.create", entityType = "OrderCost")
    public OrderCostView create(AccessContext ctx, UUID costId, UUID orderId, OrderCostWrite cmd) {
        RefOrder order = requireOrder(ctx, orderId);
        if (order.isCancelled()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Đơn đã hủy, không ghi thêm chi phí");
        }
        if (!CurrencyScale.isSupported(cmd.currency())) {
            throw invalid("currency", "Đồng tiền không được hỗ trợ");
        }
        // Danh sách chi phí trả tối đa 200 khoản: chặn ghi thêm để không khoản nào bị khuất.
        if (costs.countByOrderId(orderId) >= MAX_COSTS_PER_ORDER) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Đơn đã có tối đa " + MAX_COSTS_PER_ORDER + " khoản chi phí");
        }
        BigDecimal base = cmd.amount();
        UUID rateId = null;
        if (!BASE.equals(cmd.currency())) {
            ExchangeRate rate = rates.find(cmd.currency(), cmd.costDate()).orElseThrow(() -> invalid("costDate",
                    "Chưa có tỷ giá " + cmd.currency() + " đến ngày " + cmd.costDate()));
            CurrencyConverter.Conversion conversion = CurrencyConverter.convert(
                    Money.of(cmd.amount(), cmd.currency()), rate);
            base = conversion.baseAmount();
            rateId = conversion.rateId();
        }
        return OrderCostView.of(costs.save(new OrderCost(costId, ctx.userId(), orderId, cmd.costType(), cmd.currency(),
                cmd.amount(), base, rateId, cmd.costDate(), cmd.note())));
    }

    @Transactional
    @Audited(action = "order_cost.void", entityType = "OrderCost")
    public OrderCostView voidCost(AccessContext ctx, UUID costId, UUID orderId, String reason) {
        requireOrder(ctx, orderId);
        OrderCost cost = costs.findByIdAndOrderId(costId, orderId).orElseThrow(() ->
                new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy khoản chi phí"));
        if (cost.isVoided()) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Khoản chi phí đã hủy");
        }
        cost.markVoided(reason, ctx.userId());
        return OrderCostView.of(cost);
    }

    private RefOrder requireOrder(AccessContext ctx, UUID orderId) {
        return orders.findScopedById(orderId, ctx).orElseThrow(() ->
                new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đơn hàng"));
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
