package vn.xnk.finance.cost;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.finance.cost.LandedCostCalculator.LineInput;
import vn.xnk.finance.cost.LandedCostCalculator.Result;

class LandedCostCalculatorTest {

    @Test
    void addsGoodsAllocatedCostsAndDutyPerLine() {
        Result result = LandedCostCalculator.calculate(List.of(line(1, "10", "3000", "300"), line(2, "3", "1000", "0")),
                bd("401"));

        assertThat(result.complete()).isTrue();
        assertThat(result.lines().get(0).allocatedCost()).isEqualByComparingTo("300");
        assertThat(result.lines().get(0).landedTotal()).isEqualByComparingTo("3600");
        assertThat(result.lines().get(0).landedUnitCost()).isEqualByComparingTo("360");
        assertThat(result.lines().get(1).allocatedCost()).isEqualByComparingTo("101");
        assertThat(result.lines().get(1).landedUnitCost()).isEqualByComparingTo("367");
        assertThat(result.landedTotal()).isEqualByComparingTo("4701");
    }

    @Test
    void allocationNeverDriftsAndNeverGoesNegative() {
        List<BigDecimal> parts = LandedCostCalculator.allocate(bd("5"), java.util.Collections.nCopies(10, bd("7")));

        assertThat(parts).allSatisfy(p -> assertThat(p).isNotNegative());
        assertThat(parts.stream().reduce(BigDecimal.ZERO, BigDecimal::add)).isEqualByComparingTo("5");
        assertThat(LandedCostCalculator.allocate(bd("9"), List.of(BigDecimal.ZERO, BigDecimal.ZERO)))
                .usingElementComparator(BigDecimal::compareTo).containsExactly(BigDecimal.ZERO, bd("9"));
    }

    @Test
    void missingDutyRateOrLinesMakesItIncomplete() {
        assertThat(LandedCostCalculator.calculate(List.of(line(1, "1", "10", null)), BigDecimal.ZERO).complete())
                .isFalse();
        assertThat(LandedCostCalculator.calculate(List.of(line(1, "1", null, "1")), BigDecimal.ZERO).complete())
                .isFalse();
        assertThat(LandedCostCalculator.calculate(List.of(), BigDecimal.ZERO).complete()).isFalse();
    }

    private static LineInput line(int no, String quantity, String goods, String duty) {
        return new LineInput(no, UUID.randomUUID(), bd(quantity), goods == null ? null : bd(goods),
                duty == null ? null : bd(duty));
    }

    private static BigDecimal bd(String value) {
        return new BigDecimal(value);
    }
}
