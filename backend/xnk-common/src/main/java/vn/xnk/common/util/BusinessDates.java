package vn.xnk.common.util;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/** Ngày nghiệp vụ theo Asia/Ho_Chi_Minh; thời điểm lưu UTC (R26). */
public final class BusinessDates {

    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private BusinessDates() {
    }

    public static LocalDate businessDate(Instant instant) {
        return instant.atZone(ZONE).toLocalDate();
    }

    public static LocalDate today(Clock clock) {
        return businessDate(clock.instant());
    }

    /** Hiệu lực theo ngày, hai đầu bao gồm; {@code to == null} nghĩa là còn hiệu lực. */
    public static boolean isEffective(LocalDate day, LocalDate from, LocalDate to) {
        return !day.isBefore(from) && (to == null || !day.isAfter(to));
    }

    /** Hai khoảng ngày (hai đầu bao gồm, {@code null} là vô hạn) có chồng lấn không. */
    public static boolean rangesOverlap(LocalDate from1, LocalDate to1, LocalDate from2, LocalDate to2) {
        boolean firstStartsBeforeSecondEnds = to2 == null || !from1.isAfter(to2);
        boolean secondStartsBeforeFirstEnds = to1 == null || !from2.isAfter(to1);
        return firstStartsBeforeSecondEnds && secondStartsBeforeFirstEnds;
    }
}
