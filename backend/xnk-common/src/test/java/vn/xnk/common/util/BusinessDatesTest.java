package vn.xnk.common.util;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

class BusinessDatesTest {

    @Test
    void zoneIsHoChiMinh() {
        assertThat(BusinessDates.ZONE).isEqualTo(ZoneId.of("Asia/Ho_Chi_Minh"));
    }

    @Test
    void instantJustBeforeUtcMidnightIsNextBusinessDayInVietnam() {
        // 2026-12-16 18:00 UTC = 2026-12-17 01:00 giờ Việt Nam (R26).
        assertThat(BusinessDates.businessDate(Instant.parse("2026-12-16T18:00:00Z")))
                .isEqualTo(LocalDate.of(2026, 12, 17));
    }

    @Test
    void lastSecondOfVietnamDayStillBelongsToThatDay() {
        // 2026-12-16 16:59:59 UTC = 2026-12-16 23:59:59 giờ Việt Nam.
        assertThat(BusinessDates.businessDate(Instant.parse("2026-12-16T16:59:59Z")))
                .isEqualTo(LocalDate.of(2026, 12, 16));
    }

    @Test
    void todayUsesInjectedClockInVietnamZone() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-16T18:00:00Z"), ZoneId.of("UTC"));
        assertThat(BusinessDates.today(clock)).isEqualTo(LocalDate.of(2026, 12, 17));
    }

    @Test
    void validityIsInclusiveAndOpenEndedWhenToIsNull() {
        LocalDate from = LocalDate.of(2026, 1, 1);
        LocalDate to = LocalDate.of(2026, 6, 30);
        assertThat(BusinessDates.isEffective(LocalDate.of(2026, 1, 1), from, to)).isTrue();
        assertThat(BusinessDates.isEffective(LocalDate.of(2026, 6, 30), from, to)).isTrue();
        assertThat(BusinessDates.isEffective(LocalDate.of(2026, 7, 1), from, to)).isFalse();
        assertThat(BusinessDates.isEffective(LocalDate.of(2025, 12, 31), from, to)).isFalse();
        assertThat(BusinessDates.isEffective(LocalDate.of(2099, 1, 1), from, null)).isTrue();
    }

    @Test
    void rangesOverlapDetectsSharedBoundaryDay() {
        // [01/01, 06/30] và [06/30, 12/31] cùng chứa 06/30: chồng lấn.
        assertThat(BusinessDates.rangesOverlap(
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 6, 30),
                LocalDate.of(2026, 6, 30), LocalDate.of(2026, 12, 31))).isTrue();
    }

    @Test
    void adjacentRangesDoNotOverlap() {
        assertThat(BusinessDates.rangesOverlap(
                LocalDate.of(2026, 1, 1), LocalDate.of(2026, 6, 29),
                LocalDate.of(2026, 6, 30), null)).isFalse();
    }

    @Test
    void openEndedRangeOverlapsLaterRange() {
        assertThat(BusinessDates.rangesOverlap(
                LocalDate.of(2026, 1, 1), null,
                LocalDate.of(2030, 1, 1), LocalDate.of(2030, 12, 31))).isTrue();
    }
}
