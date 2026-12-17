package vn.xnk.common.util;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class MoneyTest {

    @Test
    void roundsVndHalfUpToZeroDecimals() {
        // 1250.5 VND làm tròn HALF_UP thành 1251 VND (R12).
        Money m = Money.of("1250.5", "VND").rounded();
        assertThat(m.amount()).isEqualByComparingTo("1251");
        assertThat(m.amount().scale()).isZero();
    }

    @Test
    void roundsUsdHalfUpToTwoDecimals() {
        assertThat(Money.of("1.005", "USD").rounded().amount()).isEqualTo(new BigDecimal("1.01"));
        assertThat(Money.of("1.004", "USD").rounded().amount()).isEqualTo(new BigDecimal("1.00"));
    }

    @Test
    void halfUpRoundsNegativeValuesAwayFromZero() {
        assertThat(Money.of("-2.5", "VND").rounded().amount()).isEqualByComparingTo("-3");
    }

    @Test
    void lineTotalMultipliesWithoutIntermediateRounding() {
        // Làm tròn chỉ ở cuối: 0.5 x 0.333 = 0.1665 -> 0.17 (không làm tròn 0.333 trước).
        Money line = Money.lineTotal(new BigDecimal("0.5"), new BigDecimal("0.333"), "USD");
        assertThat(line.amount()).isEqualTo(new BigDecimal("0.17"));
    }

    @Test
    void lineTotalOfVndUsesScaleZero() {
        Money line = Money.lineTotal(new BigDecimal("3"), new BigDecimal("1000.4"), "VND");
        assertThat(line.amount()).isEqualByComparingTo("3001");
        assertThat(line.currency()).isEqualTo("VND");
    }

    @Test
    void addRejectsDifferentCurrencies() {
        Money usd = Money.of("10", "USD");
        Money vnd = Money.of("10", "VND");
        assertThatThrownBy(() -> usd.add(vnd)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void addSameCurrencySumsAmounts() {
        Money sum = Money.of("10.10", "USD").add(Money.of("0.90", "USD"));
        assertThat(sum.amount()).isEqualByComparingTo("11.00");
    }

    @Test
    void rejectsUnknownCurrency() {
        assertThatThrownBy(() -> Money.of("1", "XYZ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> Money.of("1", "usd")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsNonNumericAmount() {
        assertThatThrownBy(() -> Money.of("abc", "USD")).isInstanceOf(NumberFormatException.class);
    }

    @Test
    void currencyScaleFollowsIsoTable() {
        assertThat(CurrencyScale.scaleOf("VND")).isZero();
        assertThat(CurrencyScale.scaleOf("JPY")).isZero();
        assertThat(CurrencyScale.scaleOf("USD")).isEqualTo(2);
        assertThat(CurrencyScale.scaleOf("EUR")).isEqualTo(2);
    }
}
