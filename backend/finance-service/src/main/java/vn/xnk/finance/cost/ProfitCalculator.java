package vn.xnk.finance.cost;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Lãi/lỗ quản trị của đơn xuất (thiết kế F3), VND: doanh thu − giá vốn − chi phí của đơn. Giá vốn một dòng = số lượng × giá vốn
 * đơn vị bình quân gia quyền của các lô nhập cùng sản phẩm có ngày đơn không sau ngày đơn xuất. Thiếu bất kỳ phần nào thì
 * không đưa ra giá vốn, lãi và biên lợi nhuận.
 */
public final class ProfitCalculator {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    /** Một dòng của đơn nhập; {@code complete = false} khi đơn nhập đó thiếu thuế hoặc tỷ giá. */
    public record ImportLot(LocalDate orderDate, BigDecimal quantity, BigDecimal landedTotal, boolean complete) {
    }

    public record SaleLine(UUID productId, BigDecimal quantity) {
    }

    public record Result(boolean complete, BigDecimal costOfGoods, BigDecimal profit, BigDecimal marginPercent,
            List<UUID> missingCostProductIds) {
    }

    private ProfitCalculator() {
    }

    /** @param revenue doanh thu VND, trống khi không xác định được */
    public static Result calculate(LocalDate orderDate, BigDecimal revenue, BigDecimal costs, List<SaleLine> lines,
            Map<UUID, List<ImportLot>> lotsByProduct) {
        BigDecimal costOfGoods = BigDecimal.ZERO;
        Set<UUID> missing = new LinkedHashSet<>();
        for (SaleLine line : lines) {
            BigDecimal lineCost = costOf(line, orderDate, lotsByProduct.getOrDefault(line.productId(), List.of()));
            if (lineCost == null) {
                missing.add(line.productId());
            } else {
                costOfGoods = costOfGoods.add(lineCost);
            }
        }
        if (revenue == null || lines.isEmpty() || !missing.isEmpty()) {
            return new Result(false, null, null, null, List.copyOf(missing));
        }
        BigDecimal profit = revenue.subtract(costOfGoods).subtract(costs);
        BigDecimal margin = revenue.signum() == 0 ? null
                : profit.multiply(HUNDRED).divide(revenue, 2, RoundingMode.HALF_UP);
        return new Result(true, costOfGoods, profit, margin, List.of());
    }

    /** Nhân trước, chia sau để chỉ làm tròn một lần. Trả null khi không có lô nào dùng được hoặc có lô chưa đủ số liệu. */
    private static BigDecimal costOf(SaleLine line, LocalDate orderDate, List<ImportLot> lots) {
        BigDecimal quantity = BigDecimal.ZERO;
        BigDecimal landed = BigDecimal.ZERO;
        for (ImportLot lot : lots) {
            if (orderDate == null || lot.orderDate().isAfter(orderDate)) {
                continue;
            }
            if (!lot.complete()) {
                return null;
            }
            quantity = quantity.add(lot.quantity());
            landed = landed.add(lot.landedTotal());
        }
        return quantity.signum() <= 0 ? null
                : line.quantity().multiply(landed).divide(quantity, 0, RoundingMode.HALF_UP);
    }
}
