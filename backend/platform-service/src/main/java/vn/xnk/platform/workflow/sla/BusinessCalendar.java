package vn.xnk.platform.workflow.sla;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Set;

public record BusinessCalendar(ZoneId zone, LocalTime open, LocalTime close, Set<DayOfWeek> workdays,
        Set<LocalDate> holidays) {
}
