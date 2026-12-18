package vn.xnk.trade.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Thành tiền dòng hàng: số lượng nhân đơn giá, làm tròn HALF_UP theo số lẻ của đồng tiền (R12, FR-018). */
class OrderLineCalculatorTest {

    @Test
    void usdLineTotalRoundsHalfUpToTwoDecimals() {
        assertThat(OrderLineCalculator.lineTotal(new BigDecimal("2.5"), new BigDecimal("10.005"), "USD"))
                .isEqualByComparingTo("25.01");
        assertThat(OrderLineCalculator.lineTotal(new BigDecimal("3"), new BigDecimal("0.335"), "USD"))
                .isEqualByComparingTo("1.01");
    }

    @Test
    void vndLineTotalHasNoDecimals() {
        BigDecimal total = OrderLineCalculator.lineTotal(new BigDecimal("3"), new BigDecimal("1234.5"), "VND");
        assertThat(total.toPlainString()).isEqualTo("3704");
    }

    @Test
    void lineTotalCarriesCurrencyScale() {
        assertThat(OrderLineCalculator.lineTotal(new BigDecimal("2"), new BigDecimal("10"), "USD").toPlainString())
                .isEqualTo("20.00");
    }

    @Test
    void fourDecimalQuantityIsSupported() {
        assertThat(OrderLineCalculator.lineTotal(new BigDecimal("1.2345"), new BigDecimal("100"), "USD")
                .toPlainString()).isEqualTo("123.45");
    }

    @Test
    void zeroPriceIsAllowed() {
        assertThat(OrderLineCalculator.lineTotal(new BigDecimal("4"), BigDecimal.ZERO, "USD").toPlainString())
                .isEqualTo("0.00");
    }

    @Test
    void orderTotalIsTheSumOfRoundedLineTotals() {
        BigDecimal total = OrderLineCalculator.total(List.of(new BigDecimal("1.01"), new BigDecimal("1.01")), "USD");
        assertThat(total.toPlainString()).isEqualTo("2.02");
    }

    @Test
    void zeroQuantityIsRejected() {
        assertInvalid(() -> OrderLineCalculator.lineTotal(BigDecimal.ZERO, BigDecimal.ONE, "USD"));
    }

    @Test
    void negativePriceIsRejected() {
        assertInvalid(() -> OrderLineCalculator.lineTotal(BigDecimal.ONE, new BigDecimal("-0.01"), "USD"));
    }

    private static void assertInvalid(org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.VALIDATION_ERROR));
    }
}
