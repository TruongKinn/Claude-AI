package vn.xnk.finance.cost;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Giá vốn đơn nhập (thiết kế F3), mọi số tiền là VND: tiền hàng + chi phí phân bổ theo giá trị dòng + thuế nhập khẩu. VAT không
 * tính vào vì được khấu trừ.
 */
public final class LandedCostCalculator {

    static final int UNIT_COST_SCALE = 4;

    /** Một dòng hàng. {@code goodsValue} trống khi thiếu tỷ giá, {@code importDuty} trống khi chưa có thuế. */
    public record LineInput(int lineNo, UUID productId, BigDecimal quantity, BigDecimal goodsValue,
            BigDecimal importDuty) {
    }

    public record LineResult(int lineNo, UUID productId, BigDecimal quantity, BigDecimal goodsValue,
            BigDecimal allocatedCost, BigDecimal importDuty, BigDecimal landedTotal, BigDecimal landedUnitCost) {
    }

    public record Result(boolean complete, BigDecimal goodsValue, BigDecimal costs, BigDecimal importDuty,
            BigDecimal landedTotal, List<LineResult> lines) {
    }

    private LandedCostCalculator() {
    }

    public static Result calculate(List<LineInput> lines, BigDecimal costs) {
        List<BigDecimal> allocated = allocate(costs, lines.stream().map(l -> orZero(l.goodsValue())).toList());
        boolean complete = !lines.isEmpty();
        BigDecimal goods = BigDecimal.ZERO;
        BigDecimal duty = BigDecimal.ZERO;
        List<LineResult> results = new ArrayList<>();
        for (int i = 0; i < lines.size(); i++) {
            LineInput line = lines.get(i);
            complete &= line.goodsValue() != null && line.importDuty() != null && line.quantity().signum() > 0;
            BigDecimal lineGoods = orZero(line.goodsValue());
            BigDecimal lineDuty = orZero(line.importDuty());
            BigDecimal landed = lineGoods.add(allocated.get(i)).add(lineDuty);
            BigDecimal unit = line.quantity().signum() > 0
                    ? landed.divide(line.quantity(), UNIT_COST_SCALE, RoundingMode.HALF_UP) : BigDecimal.ZERO;
            goods = goods.add(lineGoods);
            duty = duty.add(lineDuty);
            results.add(new LineResult(line.lineNo(), line.productId(), line.quantity(), lineGoods, allocated.get(i),
                    lineDuty, landed, unit));
        }
        return new Result(complete, goods, costs, duty, goods.add(costs).add(duty), List.copyOf(results));
    }

    /**
     * Phân bổ theo tỷ trọng, làm tròn xuống đồng; dòng cuối nhận phần dư nên tổng không lệch và không dòng nào âm. Mọi tỷ
     * trọng bằng 0 thì dồn vào dòng cuối.
     */
    static List<BigDecimal> allocate(BigDecimal total, List<BigDecimal> weights) {
        BigDecimal weightSum = weights.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        List<BigDecimal> parts = new ArrayList<>();
        BigDecimal remaining = total;
        for (int i = 0; i < weights.size(); i++) {
            BigDecimal part = remaining;
            if (i < weights.size() - 1) {
                part = weightSum.signum() == 0 ? BigDecimal.ZERO
                        : total.multiply(weights.get(i)).divide(weightSum, 0, RoundingMode.DOWN);
            }
            parts.add(part);
            remaining = remaining.subtract(part);
        }
        return parts;
    }

    private static BigDecimal orZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
