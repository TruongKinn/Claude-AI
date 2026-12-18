package vn.xnk.trade.order;

import java.math.BigDecimal;
import java.util.Collection;
import vn.xnk.common.util.Money;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Tính thành tiền dòng hàng: số lượng nhân đơn giá, làm tròn HALF_UP theo số lẻ của đồng tiền (R12, FR-018).
 * Tổng đơn là tổng các thành tiền đã làm tròn, nên khớp với từng dòng khi đối soát.
 */
public final class OrderLineCalculator {

    private OrderLineCalculator() {
    }

    public static BigDecimal lineTotal(BigDecimal quantity, BigDecimal unitPrice, String currency) {
        if (quantity == null || quantity.signum() <= 0) {
            throw invalid("quantity", "Số lượng phải lớn hơn 0");
        }
        if (unitPrice == null || unitPrice.signum() < 0) {
            throw invalid("unitPrice", "Đơn giá không được âm");
        }
        return Money.lineTotal(quantity, unitPrice, currency).amount();
    }

    public static BigDecimal total(Collection<BigDecimal> lineTotals, String currency) {
        BigDecimal sum = BigDecimal.ZERO;
        for (BigDecimal lineTotal : lineTotals) {
            sum = sum.add(lineTotal);
        }
        return Money.of(sum, currency).rounded().amount();
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
