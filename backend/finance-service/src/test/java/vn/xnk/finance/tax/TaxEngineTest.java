package vn.xnk.finance.tax;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Tính thuế (R14, FR-021): biểu thuế theo ngày hiệu lực (hai đầu khoảng bao gồm), thuế nhập khẩu trước, VAT tính trên
 * giá trị đã cộng thuế nhập khẩu. Thuần logic, không cần cơ sở dữ liệu.
 */
class TaxEngineTest {

    private static final String HS = "8471.30";
    private static final LocalDate JUNE_30 = LocalDate.of(2026, 6, 30);
    private static final LocalDate JULY_1 = LocalDate.of(2026, 7, 1);

    private final TaxEngine engine = new TaxEngine();

    @Test
    void usesTheRateInEffectOnTheGivenDateAtBothEdgesOfAPeriod() {
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        TaxRateLookup lookup = TaxRateLookup.inMemory(List.of(
                new TaxRateRow(first, HS, "IMPORT_DUTY", bd("0.05"), LocalDate.of(2026, 1, 1), JUNE_30),
                new TaxRateRow(second, HS, "IMPORT_DUTY", bd("0.08"), JULY_1, null),
                new TaxRateRow(UUID.randomUUID(), HS, "VAT", bd("0.10"), LocalDate.of(2026, 1, 1), null)));

        TaxEngine.TaxResult onLastDayOfFirst = engine.calculate("USD", bd("1000.00"), HS, JUNE_30, lookup);
        TaxEngine.TaxResult onFirstDayOfSecond = engine.calculate("USD", bd("1000.00"), HS, JULY_1, lookup);

        assertThat(onLastDayOfFirst.importDuty().taxRateId()).isEqualTo(first);
        assertThat(onLastDayOfFirst.importDuty().rate()).isEqualByComparingTo("0.05");
        assertThat(onFirstDayOfSecond.importDuty().taxRateId()).isEqualTo(second);
        assertThat(onFirstDayOfSecond.importDuty().rate()).isEqualByComparingTo("0.08");
    }

    @Test
    void failsWhenNoRateCoversTheDateInsteadOfUsingZero() {
        TaxRateLookup lookup = TaxRateLookup.inMemory(List.of(
                new TaxRateRow(UUID.randomUUID(), HS, "IMPORT_DUTY", bd("0.05"), LocalDate.of(2026, 1, 1), null),
                new TaxRateRow(UUID.randomUUID(), HS, "VAT", bd("0.10"), LocalDate.of(2026, 1, 1), null)));

        assertThatThrownBy(() -> engine.calculate("USD", bd("1000.00"), HS, LocalDate.of(2025, 12, 31), lookup))
                .isInstanceOf(TaxRateMissingException.class);
    }

    @Test
    void vatIsComputedOnTheValuePlusImportDuty() {
        TaxRateLookup lookup = TaxRateLookup.inMemory(List.of(
                new TaxRateRow(UUID.randomUUID(), HS, "IMPORT_DUTY", bd("0.10"), LocalDate.of(2026, 1, 1), null),
                new TaxRateRow(UUID.randomUUID(), HS, "VAT", bd("0.10"), LocalDate.of(2026, 1, 1), null)));

        TaxEngine.TaxResult result = engine.calculate("USD", bd("1000.00"), HS, JUNE_30, lookup);

        assertThat(result.importDuty().basisAmount()).isEqualByComparingTo("1000.00");
        assertThat(result.importDuty().taxAmount()).isEqualByComparingTo("100.00");
        // VAT trên 1000 + 100 = 1100, tức 110.00 (không phải 100.00 nếu chỉ tính trên giá trị hàng).
        assertThat(result.vat().basisAmount()).isEqualByComparingTo("1100.00");
        assertThat(result.vat().taxAmount()).isEqualByComparingTo("110.00");
    }

    @Test
    void roundsEachTaxHalfUpToTheCurrencyScale() {
        TaxRateLookup lookup = TaxRateLookup.inMemory(List.of(
                new TaxRateRow(UUID.randomUUID(), HS, "IMPORT_DUTY", bd("0.0005"), LocalDate.of(2026, 1, 1), null),
                new TaxRateRow(UUID.randomUUID(), HS, "VAT", bd("0.10"), LocalDate.of(2026, 1, 1), null)));

        // VND không có số lẻ: thuế nhập khẩu 1000 x 0.0005 = 0.5 -> 1; VAT trên 1001 x 0.10 = 100.1 -> 100.
        TaxEngine.TaxResult result = engine.calculate("VND", bd("1000"), HS, JUNE_30, lookup);

        assertThat(result.importDuty().taxAmount()).isEqualByComparingTo("1");
        assertThat(result.vat().basisAmount()).isEqualByComparingTo("1001");
        assertThat(result.vat().taxAmount()).isEqualByComparingTo("100");
    }

    private static BigDecimal bd(String value) {
        return new BigDecimal(value);
    }
}
