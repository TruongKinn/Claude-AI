package vn.xnk.finance.ledger;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.xnk.finance.ledger.DueTrigger.ARRIVAL_DATE;
import static vn.xnk.finance.ledger.DueTrigger.BL_DATE;
import static vn.xnk.finance.ledger.DueTrigger.ORDER_DATE;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import vn.xnk.finance.ledger.InstallmentPlan.Installment;
import vn.xnk.finance.ledger.InstallmentPlan.Term;

/** Chia đợt: tổng luôn đúng bằng giá trị đơn, mọi đợt lớn hơn 0, đợt cuối nhận phần dư. */
class InstallmentPlanTest {

    private static final LocalDate ORDERED = LocalDate.of(2026, 1, 31);

    @Test
    void noTermsKeepsOneItemWithoutDueDate() {
        assertThat(InstallmentPlan.split(new BigDecimal("100.00"), "USD", List.of(), ORDERED))
                .containsExactly(new Installment(1, 1, new BigDecimal("100.00"), null, null, null));
    }

    @Test
    void lastInstallmentTakesTheRemainder() {
        List<Installment> plan = InstallmentPlan.split(new BigDecimal("100.0001"), "USD",
                List.of(term("33.33", ORDER_DATE, 0), term("33.33", BL_DATE, 30), term("33.34", ARRIVAL_DATE, 60)),
                ORDERED);

        assertThat(plan).extracting(i -> i.amount().toPlainString()).containsExactly("33.33", "33.33", "33.3401");
        assertThat(plan).extracting(Installment::no).containsExactly(1, 2, 3);
        assertThat(plan).allSatisfy(i -> assertThat(i.count()).isEqualTo(3));
    }

    @Test
    void onlyOrderDateHasADueDateImmediately() {
        List<Installment> plan = InstallmentPlan.split(BigDecimal.TEN, "USD",
                List.of(term("50", ORDER_DATE, 30), term("50", BL_DATE, 15)), ORDERED);

        assertThat(plan.get(0).dueDate()).isEqualTo(LocalDate.of(2026, 3, 2));
        assertThat(plan.get(1).dueDate()).isNull();
        assertThat(plan.get(1).days()).isEqualTo(15);
    }

    @Test
    void installmentRoundedToZeroIsMergedIntoTheLast() {
        List<Installment> plan = InstallmentPlan.split(new BigDecimal("0.10"), "USD",
                List.of(term("1", ORDER_DATE, 0), term("99", BL_DATE, 5)), ORDERED);

        assertThat(plan).hasSize(1);
        assertThat(plan.get(0).amount()).isEqualByComparingTo("0.10");
        assertThat(plan.get(0).count()).isEqualTo(1);
        assertThat(plan.get(0).trigger()).isEqualTo(BL_DATE);
    }

    /** 10 đợt 10% của số rất nhỏ: làm tròn lên từng đợt sẽ vượt tổng nếu không chặn. */
    @ParameterizedTest
    @ValueSource(strings = {"0.0001", "0.0004", "0.0005", "0.0009", "0.0015", "0.05", "0.15", "0.95", "7", "100.0001", "999999999999999.9999"})
    void sumIsExactAndEveryInstallmentIsPositive(String total) {
        for (String currency : List.of("USD", "VND")) {
            List<Installment> plan = InstallmentPlan.split(new BigDecimal(total), currency,
                    Collections.nCopies(10, term("10", ORDER_DATE, 1)), ORDERED);

            assertThat(plan.stream().map(Installment::amount).reduce(BigDecimal.ZERO, BigDecimal::add))
                    .isEqualByComparingTo(total);
            assertThat(plan).allSatisfy(i -> assertThat(i.amount()).isPositive());
            assertThat(plan).allSatisfy(i -> assertThat(i.count()).isEqualTo(plan.size()));
        }
    }

    @Test
    void vndInstallmentsAreWholeDong() {
        List<Installment> plan = InstallmentPlan.split(new BigDecimal("1000001"), "VND",
                List.of(term("33.33", ORDER_DATE, 0), term("33.33", BL_DATE, 30), term("33.34", ARRIVAL_DATE, 60)),
                ORDERED);

        assertThat(plan).extracting(i -> i.amount().toPlainString()).containsExactly("333300", "333300", "333401");
    }

    @Test
    void minorUnitFollowsTheCurrencyAndFallsBackToTwo() {
        assertThat(List.of("VND", "JPY", "USD", "EUR", "ZZZ", "XXX")).extracting(InstallmentPlan::minorUnitScale)
                .containsExactly(0, 0, 2, 2, 2, 2);
    }

    private static Term term(String percent, DueTrigger trigger, int days) {
        return new Term(new BigDecimal(percent), trigger, days);
    }
}
