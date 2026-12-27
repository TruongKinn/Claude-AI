package vn.xnk.finance.cost;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.finance.cost.ProfitCalculator.ImportLot;
import vn.xnk.finance.cost.ProfitCalculator.Result;
import vn.xnk.finance.cost.ProfitCalculator.SaleLine;

class ProfitCalculatorTest {

    private static final LocalDate SOLD = LocalDate.of(2026, 5, 10);
    private static final UUID PRODUCT = UUID.randomUUID();

    @Test
    void usesTheWeightedAverageOfImportsUpToTheSaleDate() {
        // (10 x 100 + 30 x 200) / 40 = 175; lô ngày 11/5 không được tính.
        Result result = calculate("1000", "50", "4", List.of(lot(SOLD.minusDays(9), "10", "1000", true),
                lot(SOLD, "30", "6000", true), lot(SOLD.plusDays(1), "1", "999999", true)));

        assertThat(result.complete()).isTrue();
        assertThat(result.costOfGoods()).isEqualByComparingTo("700");
        assertThat(result.profit()).isEqualByComparingTo("250");
        assertThat(result.marginPercent()).isEqualTo(new BigDecimal("25.00"));
    }

    @Test
    void lossGivesANegativeMargin() {
        assertThat(calculate("300", "0", "4", List.of(lot(SOLD, "1", "100", true))).marginPercent())
                .isEqualTo(new BigDecimal("-33.33"));
    }

    @Test
    void zeroRevenueHasProfitButNoMargin() {
        Result result = calculate("0", "10", "1", List.of(lot(SOLD, "1", "100", true)));

        assertThat(result.complete()).isTrue();
        assertThat(result.profit()).isEqualByComparingTo("-110");
        assertThat(result.marginPercent()).isNull();
    }

    @Test
    void anyMissingPieceHidesCostProfitAndMargin() {
        Result noImport = calculate("1000", "0", "1", List.of());
        Result incompleteLot = calculate("1000", "0", "1",
                List.of(lot(SOLD, "1", "100", true), lot(SOLD, "1", "100", false)));
        Result noLines = ProfitCalculator.calculate(SOLD, BigDecimal.TEN, BigDecimal.ZERO, List.of(), Map.of());

        assertThat(noImport).isEqualTo(new Result(false, null, null, null, List.of(PRODUCT)));
        assertThat(incompleteLot).isEqualTo(noImport);
        assertThat(noLines).isEqualTo(new Result(false, null, null, null, List.of()));
        assertThat(ProfitCalculator.calculate(null, BigDecimal.TEN, BigDecimal.ZERO,
                List.of(new SaleLine(PRODUCT, BigDecimal.ONE)), Map.of(PRODUCT, List.of(lot(SOLD, "1", "1", true))))
                .complete()).isFalse();
    }

    private static Result calculate(String revenue, String costs, String quantity, List<ImportLot> lots) {
        return ProfitCalculator.calculate(SOLD, new BigDecimal(revenue), new BigDecimal(costs),
                List.of(new SaleLine(PRODUCT, new BigDecimal(quantity))), Map.of(PRODUCT, lots));
    }

    private static ImportLot lot(LocalDate date, String quantity, String landed, boolean complete) {
        return new ImportLot(date, new BigDecimal(quantity), new BigDecimal(landed), complete);
    }
}
