package vn.xnk.finance.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import vn.xnk.finance.reminder.DebtReminderPolicy.Kind;
import vn.xnk.finance.reminder.DebtReminderPolicy.Reminder;

/** Mốc nhắc nợ: còn 1 đến 7 ngày, đúng hạn, quá hạn ngày 1, 8, 15... */
class DebtReminderPolicyTest {

    private static final LocalDate DUE = LocalDate.of(2026, 6, 10);

    /** offset: hôm nay − hạn; reference: mốc − hạn. */
    @ParameterizedTest
    @CsvSource({"-7,DUE_SOON,0,7", "-1,DUE_SOON,0,1", "0,DUE_TODAY,0,0", "1,OVERDUE,1,1", "7,OVERDUE,1,7",
            "8,OVERDUE,8,8", "14,OVERDUE,8,14", "15,OVERDUE,15,15", "100,OVERDUE,99,100"})
    void kindReferenceAndDays(int offset, Kind kind, int reference, int days) {
        assertThat(DebtReminderPolicy.remind(DUE, DUE.plusDays(offset)))
                .contains(new Reminder(kind, DUE.plusDays(reference), days));
    }

    @Test
    void nothingBeforeSevenDays() {
        assertThat(DebtReminderPolicy.remind(DUE, DUE.minusDays(8))).isEmpty();
    }

    @Test
    void aDailyRunSendsOnePerMilestoneAndAMissedDayIsCaughtUp() {
        Set<String> daily = new HashSet<>();
        Set<String> missingMilestones = new HashSet<>();
        for (int day = -10; day <= 20; day++) {
            Reminder reminder = DebtReminderPolicy.remind(DUE, DUE.plusDays(day)).orElse(null);
            if (reminder == null) {
                continue;
            }
            String key = reminder.kind() + "/" + reminder.referenceDate();
            daily.add(key);
            // Bỏ đúng các ngày mốc, trừ ngày đến hạn (DUE_TODAY chỉ có nghĩa trong ngày đó).
            if (day != -7 && day != 1 && day != 8 && day != 15) {
                missingMilestones.add(key);
            }
        }
        assertThat(daily).hasSize(5);
        assertThat(missingMilestones).isEqualTo(daily);
    }
}
