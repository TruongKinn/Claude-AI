package vn.xnk.trade.lc;

import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Component;
import vn.xnk.common.jobs.JobOutcome;

/**
 * Quét các L/C còn hạn phải theo dõi và nhắc ở mốc 7, 3, 1, 0 ngày (thiết kế F6); hạn vừa qua mà
 * chưa nhắc mốc 0 thì nhắc bù một lần, {@code daysLeft} âm. Mỗi L/C một giao dịch: một L/C lỗi
 * không chặn các L/C khác và được thử lại ở lần chạy sau. Chạy không có ngữ cảnh người dùng nên không áp phạm vi.
 */
@Component
public class LcDeadlineReminderJob {

    public static final String JOB = "lc-deadline-reminder";
    public static final String LOCK = "trade-lc-deadline-reminder";

    static final int BATCH = 500;
    private static final Set<LcStatus> OPEN = EnumSet.of(LcStatus.ISSUED, LcStatus.DISCREPANT);
    private static final UUID START = new UUID(0L, 0L);
    private static final Logger log = LoggerFactory.getLogger(LcDeadlineReminderJob.class);

    private final LetterOfCreditRepository letters;
    private final LcReminderService reminders;

    public LcDeadlineReminderJob(LetterOfCreditRepository letters, LcReminderService reminders) {
        this.letters = letters;
        this.reminders = reminders;
    }

    /** {@code processed} là số nhắc đã phát, {@code failed} là số L/C lỗi. */
    public JobOutcome run(LocalDate today) {
        int sent = 0;
        int failed = 0;
        String firstError = null;
        UUID after = START;
        List<UUID> batch;
        do {
            batch = letters.findReminderCandidates(OPEN, today.minusDays(LcDeadlines.CATCH_UP_DAYS), after, Limit.of(BATCH));
            for (UUID id : batch) {
                try {
                    sent += reminders.remind(id, today);
                } catch (RuntimeException ex) {
                    failed++;
                    log.warn("Nhắc hạn L/C {} lỗi", id, ex);
                    if (firstError == null) {
                        firstError = "L/C " + id + ": " + ex.getClass().getSimpleName();
                    }
                }
                after = id;
            }
        } while (batch.size() == BATCH);
        return JobOutcome.completed(sent, failed, firstError);
    }
}
