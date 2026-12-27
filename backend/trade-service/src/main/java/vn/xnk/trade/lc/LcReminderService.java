package vn.xnk.trade.lc;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.OptionalInt;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.trade.common.TradeEventPublisher;
import vn.xnk.trade.lc.LcDeadlines.Deadline;

/**
 * Nhắc hạn của một L/C trong một giao dịch: dòng {@code lc_reminder_log} và sự kiện outbox cùng commit, nên chạy lại
 * không gửi trùng và lỗi giữa chừng không làm mất nhắc.
 */
@Service
public class LcReminderService {

    static final String EVENT = "lc.deadline_approaching";

    private final LetterOfCreditRepository letters;
    private final TradeEventPublisher events;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public LcReminderService(LetterOfCreditRepository letters, TradeEventPublisher events, JdbcTemplate jdbc,
            Clock clock) {
        this.letters = letters;
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** Trả số nhắc vừa phát cho L/C này. */
    @Transactional
    public int remind(UUID lcId, LocalDate today) {
        LetterOfCredit lc = letters.findById(lcId).orElse(null);
        if (lc == null) {
            return 0;
        }
        int sent = 0;
        for (Deadline deadline : LcDeadlines.open(lc)) {
            long daysLeft = ChronoUnit.DAYS.between(today, deadline.date());
            OptionalInt milestone = LcDeadlines.milestone(daysLeft);
            if (milestone.isPresent() && markSent(lcId, deadline, milestone.getAsInt())) {
                publish(lc, deadline, daysLeft);
                sent++;
            }
        }
        return sent;
    }

    private boolean markSent(UUID lcId, Deadline deadline, int milestone) {
        return jdbc.update("INSERT INTO lc_reminder_log (lc_id, deadline_type, deadline, milestone, sent_at) "
                + "VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING", lcId, deadline.type().name(), deadline.date(),
                milestone, Timestamp.from(clock.instant())) == 1;
    }

    private void publish(LetterOfCredit lc, Deadline deadline, long daysLeft) {
        events.publish(EVENT, "LetterOfCredit", lc.getId(), Map.of(
                "lcId", lc.getId().toString(),
                "lcNo", lc.getLcNo(),
                "contractId", lc.getContractId().toString(),
                "partnerId", lc.getPartnerId().toString(),
                "branchId", lc.getBranchId().toString(),
                "deadlineType", deadline.type().name(),
                "deadline", deadline.date().toString(),
                "daysLeft", daysLeft));
    }
}
