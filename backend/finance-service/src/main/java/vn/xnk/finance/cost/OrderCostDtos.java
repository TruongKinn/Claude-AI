package vn.xnk.finance.cost;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Hình dạng JSON của chi phí, giá vốn và lãi/lỗ (finance-service.yaml, order-costs). Số tiền là chuỗi thập phân. */
public final class OrderCostDtos {

    private OrderCostDtos() {
    }

    public record OrderCostWrite(
            @NotNull CostType costType,
            @NotNull @Pattern(regexp = "[A-Z]{3}") String currency,
            @NotNull @Positive @Digits(integer = 15, fraction = 4) BigDecimal amount,
            @NotNull LocalDate costDate,
            @Size(max = 500) String note) {
    }

    public record VoidRequest(@NotBlank @Size(max = 1000) String reason) {
    }

    public record OrderCostView(UUID id, UUID orderId, CostType costType, String currency, String amount,
            String baseAmount, LocalDate costDate, String note, boolean voided, String voidReason, UUID createdBy,
            Instant createdAt) {

        static OrderCostView of(OrderCost c) {
            return new OrderCostView(c.getId(), c.getOrderId(), c.getCostType(), c.getCurrency(), money(c.getAmount()),
                    money(c.getBaseAmount()), c.getCostDate(), c.getNote(), c.isVoided(), c.getVoidReason(),
                    c.getCreatedBy(), c.getCreatedAt());
        }
    }

    /** Bước thuế dùng cho giá vốn: FINAL nếu đã thông quan, chưa có thì ESTIMATE, không có thuế thì NONE. */
    public enum TaxStage {
        NONE,
        ESTIMATE,
        FINAL
    }

    public record LandedCostLineView(int lineNo, UUID productId, String quantity, String goodsValue,
            String allocatedCost, String importDuty, String landedTotal, String landedUnitCost) {
    }

    public record LandedCostView(UUID orderId, String baseCurrency, boolean complete, TaxStage taxStage,
            String goodsValue, String costs, String importDuty, String landedTotal, List<LandedCostLineView> lines) {
    }

    public record OrderProfitView(UUID orderId, String orderNo, UUID partnerId, UUID branchId, LocalDate orderDate,
            String baseCurrency, boolean complete, String revenue, String costOfGoods, String costs, String profit,
            String marginPercent, List<UUID> missingCostProductIds) {
    }

    static String money(BigDecimal value) {
        return value == null ? null : value.setScale(4, RoundingMode.HALF_UP).toPlainString();
    }
}
