package vn.xnk.logistics.demurrage;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Quy tắc ngày của F2: ngày miễn phí cuối = ngày bắt đầu + số ngày miễn phí − 1. Thuần logic. */
class StorageChargeCalculatorTest {

    private static final LocalDate START = LocalDate.of(2026, 12, 1);
    private static final BigDecimal RATE = new BigDecimal("50.2500");

    /** Bắt đầu 01/12, 7 ngày miễn phí: ngày miễn phí cuối là 07/12. */
    @ParameterizedTest(name = "hôm nay {0}: {1}, còn {2}, tính phí {3}")
    @CsvSource({
        "2026-12-01, RUNNING, 6, 0, 0.0000",
        "2026-12-03, RUNNING, 4, 0, 0.0000",
        "2026-12-04, EXPIRING, 3, 0, 0.0000",
        "2026-12-07, EXPIRING, 0, 0, 0.0000",
        "2026-12-08, EXCEEDED, -1, 1, 50.2500",
        "2026-12-10, EXCEEDED, -3, 3, 150.7500",
        "2027-01-07, EXCEEDED, -31, 31, 1557.7500"})
    void runningChargeFollowsTheLastFreeDate(LocalDate today, StorageState state, int daysLeft, int charged,
            BigDecimal amount) {
        var result = StorageChargeCalculator.calculate(START, null, 7, RATE, today);

        assertThat(result.lastFreeDate()).isEqualTo(LocalDate.of(2026, 12, 7));
        assertThat(result.state()).isEqualTo(state);
        assertThat(result.daysLeft()).isEqualTo(daysLeft);
        assertThat(result.chargeableDays()).isEqualTo(charged);
        assertThat(result.estimatedAmount()).isEqualTo(amount);
    }

    @Test
    void zeroFreeDaysChargesFromTheFirstDay() {
        var result = StorageChargeCalculator.calculate(START, null, 0, RATE, START);

        assertThat(result.lastFreeDate()).isEqualTo(START.minusDays(1));
        assertThat(result.state()).isEqualTo(StorageState.EXCEEDED);
        assertThat(result.chargeableDays()).isEqualTo(1);
    }

    @Test
    void oneFreeDayIsFreeOnTheFirstDayOnly() {
        assertThat(StorageChargeCalculator.calculate(START, null, 1, RATE, START).chargeableDays()).isZero();
        assertThat(StorageChargeCalculator.calculate(START, null, 1, RATE, START.plusDays(1)).chargeableDays())
                .isEqualTo(1);
    }

    /** Đã dừng: số ngày tính phí theo ngày dừng, không tăng theo hôm nay. */
    @ParameterizedTest(name = "dừng {0}: tính phí {1}")
    @CsvSource({"2026-12-01, 0", "2026-12-07, 0", "2026-12-08, 1", "2026-12-12, 5"})
    void stoppedChargeUsesTheStopDate(LocalDate stop, int charged) {
        var result = StorageChargeCalculator.calculate(START, stop, 7, RATE, LocalDate.of(2027, 3, 1));

        assertThat(result.state()).isEqualTo(StorageState.STOPPED);
        assertThat(result.chargeableDays()).isEqualTo(charged);
        assertThat(result.daysLeft()).isNull();
        assertThat(result.lastFreeDate()).isEqualTo(LocalDate.of(2026, 12, 7));
    }

    @Test
    void notStartedHasNoDatesAndNoCharge() {
        var result = StorageChargeCalculator.calculate(null, null, 7, RATE, START);

        assertThat(result.state()).isEqualTo(StorageState.NOT_STARTED);
        assertThat(result.lastFreeDate()).isNull();
        assertThat(result.daysLeft()).isNull();
        assertThat(result.chargeableDays()).isZero();
        assertThat(result.estimatedAmount()).isEqualByComparingTo("0");
    }

    @Test
    void stoppedOnAnUnknownDateHasNoDaysAndNoAmount() {
        var result = StorageChargeCalculator.stoppedOnUnknownDate(START, 7);

        assertThat(result.state()).isEqualTo(StorageState.STOPPED);
        assertThat(result.lastFreeDate()).isEqualTo(LocalDate.of(2026, 12, 7));
        assertThat(result.daysLeft()).isNull();
        assertThat(result.chargeableDays()).isZero();
        assertThat(result.estimatedAmount()).isNull();
    }

    @Test
    void amountIsNullWithoutARate() {
        assertThat(StorageChargeCalculator.calculate(START, null, 0, null, START).estimatedAmount()).isNull();
        assertThat(StorageChargeCalculator.calculate(null, null, 0, null, START).estimatedAmount()).isNull();
    }
}
