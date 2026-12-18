package vn.xnk.finance.ledger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.common.util.Money;
import vn.xnk.finance.rate.ExchangeRate;

/**
 * Quy đổi khi ghi sổ (R12, FR-018): làm tròn HALF_UP một lần ở cuối theo số lẻ của VND (đồng tiền gốc), không làm
 * tròn ở bước trung gian, và lưu {@code rate_id} để tái tính (SC-006).
 */
class CurrencyConversionTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 18);

    @Test
    void roundsHalfUpOnPostingToTheBaseCurrencyScale() {
        ExchangeRate usd = usd("25430.125");

        CurrencyConverter.Conversion conversion = CurrencyConverter.convert(Money.of("100.00", "USD"), usd);

        // 100 x 25430.125 = 2543012.5, HALF_UP lên 2543013 (HALF_EVEN sẽ cho 2543012).
        assertThat(conversion.baseAmount()).isEqualByComparingTo("2543013");
        assertThat(conversion.baseAmount().scale()).isZero();
    }

    @Test
    void storesTheRateIdUsedForTheConversion() {
        ExchangeRate usd = usd("25000");

        CurrencyConverter.Conversion conversion = CurrencyConverter.convert(Money.of("3.50", "USD"), usd);

        assertThat(conversion.rateId()).isEqualTo(usd.getId());
        assertThat(conversion.baseAmount()).isEqualByComparingTo("87500");
    }

    @Test
    void rejectsAMoneyAmountWhoseCurrencyDoesNotMatchTheRate() {
        ExchangeRate usd = usd("25000");

        assertThatThrownBy(() -> CurrencyConverter.convert(Money.of("1.00", "EUR"), usd))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private static ExchangeRate usd(String rateToBase) {
        return rate("USD", rateToBase);
    }

    private static ExchangeRate rate(String currency, String rateToBase) {
        return new ExchangeRate(UUID.randomUUID(), null, currency, DAY, new BigDecimal(rateToBase), "TEST", false,
                true, Instant.parse("2026-12-18T03:00:00Z"));
    }
}
