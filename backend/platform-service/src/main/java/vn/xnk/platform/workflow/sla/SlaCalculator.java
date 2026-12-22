package vn.xnk.platform.workflow.sla;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import vn.xnk.platform.workflow.definition.CalendarType;
import vn.xnk.platform.workflow.definition.SlaDef;

/** Tính hạn SLA theo giờ liên tục hoặc theo lịch làm việc của chi nhánh phụ trách. */
public final class SlaCalculator {

    private static final int MAX_DAYS = 3660;

    private SlaCalculator() {
    }

    public static Instant dueAt(Instant readyAt, SlaDef sla, BusinessCalendar cal, Duration paused) {
        Duration total = Duration.ofHours(sla.hours()).plus(paused);
        if (sla.calendar() == CalendarType.CALENDAR) {
            return readyAt.plus(total);
        }
        Duration left = total;
        LocalDate day = readyAt.atZone(cal.zone()).toLocalDate();
        for (int i = 0; i < MAX_DAYS; i++, day = day.plusDays(1)) {
            if (!working(cal, day)) {
                continue;
            }
            Instant open = max(readyAt, at(cal, day, true));
            Instant close = at(cal, day, false);
            if (!open.isBefore(close)) {
                continue;
            }
            Duration window = Duration.between(open, close);
            if (left.compareTo(window) <= 0) {
                return open.plus(left);
            }
            left = left.minus(window);
        }
        throw new IllegalStateException("Lịch làm việc không đủ ngày để tính hạn");
    }

    /** Thời lượng từ {@code from} đến {@code to} (âm nếu {@code to} đứng trước). */
    public static Duration between(Instant from, Instant to, CalendarType type, BusinessCalendar cal) {
        if (type == CalendarType.CALENDAR) {
            return Duration.between(from, to);
        }
        if (to.isBefore(from)) {
            return between(to, from, type, cal).negated();
        }
        Duration sum = Duration.ZERO;
        LocalDate last = to.atZone(cal.zone()).toLocalDate();
        LocalDate day = from.atZone(cal.zone()).toLocalDate();
        for (int i = 0; i < MAX_DAYS && !day.isAfter(last); i++, day = day.plusDays(1)) {
            if (!working(cal, day)) {
                continue;
            }
            Instant open = max(from, at(cal, day, true));
            Instant close = at(cal, day, false);
            Instant end = to.isBefore(close) ? to : close;
            if (open.isBefore(end)) {
                sum = sum.plus(Duration.between(open, end));
            }
        }
        return sum;
    }

    private static boolean working(BusinessCalendar cal, LocalDate day) {
        return cal.workdays().contains(day.getDayOfWeek()) && !cal.holidays().contains(day);
    }

    private static Instant at(BusinessCalendar cal, LocalDate day, boolean opening) {
        return ZonedDateTime.of(day, opening ? cal.open() : cal.close(), cal.zone()).toInstant();
    }

    private static Instant max(Instant a, Instant b) {
        return a.isAfter(b) ? a : b;
    }
}
