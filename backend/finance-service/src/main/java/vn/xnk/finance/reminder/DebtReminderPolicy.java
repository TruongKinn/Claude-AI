package vn.xnk.finance.reminder;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

/**
 * Quy tắc nhắc nợ (thiết kế F1): {@code DUE_SOON} một lần khi còn 1 đến 7 ngày, {@code DUE_TODAY} một lần, {@code OVERDUE} ở ngày
 * quá hạn thứ 1 rồi mỗi 7 ngày. {@code referenceDate} định danh một lần nhắc: job lỡ ngày thì lần chạy sau vẫn ra cùng mốc
 * gần nhất nên gửi bù đúng một lần, chạy lại thì trùng khóa và không gửi.
 */
public final class DebtReminderPolicy {

    static final int DUE_SOON_DAYS = 7;
    static final int OVERDUE_STEP_DAYS = 7;

    public enum Kind {
        DUE_SOON("account_item.due_soon"),
        DUE_TODAY("account_item.due_today"),
        OVERDUE("account_item.overdue");

        private final String eventType;

        Kind(String eventType) {
            this.eventType = eventType;
        }

        public String eventType() {
            return eventType;
        }
    }

    /** @param days số ngày còn lại (DUE_SOON), 0 (DUE_TODAY) hoặc số ngày đã quá (OVERDUE) */
    public record Reminder(Kind kind, LocalDate referenceDate, int days) {
    }

    private DebtReminderPolicy() {
    }

    public static Optional<Reminder> remind(LocalDate dueDate, LocalDate today) {
        int overdue = Math.toIntExact(ChronoUnit.DAYS.between(dueDate, today));
        if (overdue < -DUE_SOON_DAYS) {
            return Optional.empty();
        }
        if (overdue < 0) {
            return Optional.of(new Reminder(Kind.DUE_SOON, dueDate, -overdue));
        }
        if (overdue == 0) {
            return Optional.of(new Reminder(Kind.DUE_TODAY, dueDate, 0));
        }
        int step = (overdue - 1) / OVERDUE_STEP_DAYS;
        return Optional.of(new Reminder(Kind.OVERDUE, dueDate.plusDays(1L + (long) step * OVERDUE_STEP_DAYS), overdue));
    }
}
