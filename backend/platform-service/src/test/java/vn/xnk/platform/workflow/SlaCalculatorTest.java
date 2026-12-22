package vn.xnk.platform.workflow;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import vn.xnk.platform.workflow.definition.CalendarType;
import vn.xnk.platform.workflow.definition.SlaDef;
import vn.xnk.platform.workflow.sla.BusinessCalendar;
import vn.xnk.platform.workflow.sla.SlaCalculator;

class SlaCalculatorTest {

    private static final SlaDef EIGHT = new SlaDef(8, CalendarType.BUSINESS, 2);

    private static BusinessCalendar calendar(String zone, LocalDate... holidays) {
        return new BusinessCalendar(ZoneId.of(zone), LocalTime.of(8, 0), LocalTime.of(17, 0),
                EnumSet.range(DayOfWeek.MONDAY, DayOfWeek.FRIDAY), Set.of(holidays));
    }

    private static Instant at(String iso) {
        return OffsetDateTime.parse(iso).toInstant();
    }

    private static final BusinessCalendar VN = calendar("Asia/Ho_Chi_Minh");

    @Test
    void fridayAfternoonRunsOverTheWeekend() {
        assertThat(SlaCalculator.dueAt(at("2027-01-08T16:00+07:00"), EIGHT, VN, Duration.ZERO))
                .isEqualTo(at("2027-01-11T15:00+07:00"));
    }

    @Test
    void weekendStartCountsFromMondayOpening() {
        assertThat(SlaCalculator.dueAt(at("2027-01-09T10:00+07:00"), EIGHT, VN, Duration.ZERO))
                .isEqualTo(at("2027-01-11T16:00+07:00"));
    }

    @Test
    void holidayIsSkipped() {
        BusinessCalendar cal = calendar("Asia/Ho_Chi_Minh", LocalDate.of(2027, 1, 11));
        assertThat(SlaCalculator.dueAt(at("2027-01-08T16:00+07:00"), EIGHT, cal, Duration.ZERO))
                .isEqualTo(at("2027-01-12T15:00+07:00"));
    }

    @Test
    void usesTheTimezoneOfTheResponsibleBranch() {
        // 16:00 giờ Việt Nam là 18:00 ở Seoul: đã hết giờ làm thứ Sáu.
        assertThat(SlaCalculator.dueAt(at("2027-01-08T16:00+07:00"), EIGHT, calendar("Asia/Seoul"), Duration.ZERO))
                .isEqualTo(at("2027-01-11T16:00+09:00"));
    }

    @Test
    void calendarHoursIgnoreTheWorkingCalendar() {
        SlaDef sla = new SlaDef(48, CalendarType.CALENDAR, 4);
        assertThat(SlaCalculator.dueAt(at("2027-01-08T16:00+07:00"), sla, VN, Duration.ofHours(1)))
                .isEqualTo(at("2027-01-10T17:00+07:00"));
    }

    @Test
    void pausedWorkingTimeExtendsTheDueDate() {
        assertThat(SlaCalculator.dueAt(at("2027-01-04T08:00+07:00"), EIGHT, VN, Duration.ofHours(2)))
                .isEqualTo(at("2027-01-05T09:00+07:00"));
    }

    @Test
    void elapsedCountsOnlyWorkingTimeAndIsSigned() {
        Instant friday = at("2027-01-08T16:00+07:00");
        Instant monday = at("2027-01-11T09:00+07:00");
        assertThat(SlaCalculator.between(friday, monday, CalendarType.BUSINESS, VN)).isEqualTo(Duration.ofHours(2));
        assertThat(SlaCalculator.between(monday, friday, CalendarType.BUSINESS, VN)).isEqualTo(Duration.ofHours(-2));
        assertThat(SlaCalculator.between(friday, monday, CalendarType.CALENDAR, VN)).isEqualTo(Duration.ofHours(65));
    }
}
