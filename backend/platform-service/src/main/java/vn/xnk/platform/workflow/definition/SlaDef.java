package vn.xnk.platform.workflow.definition;

/** Hạn xử lý một bước: {@code hours} giờ theo lịch làm việc (BUSINESS) hoặc giờ liên tục (CALENDAR). */
public record SlaDef(int hours, CalendarType calendar, int warnBeforeHours) {
}
