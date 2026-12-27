package vn.xnk.finance.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.support.StorageBasedLockProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.common.jobs.JobRunService;
import vn.xnk.finance.ledger.LedgerService;
import vn.xnk.finance.support.EventSchemaCheck;
import vn.xnk.finance.support.FinanceIntegrationTest;

/** Job nhắc nợ: đúng mốc, khớp schema, chạy lại không gửi trùng, lỡ ngày gửi bù một lần, đổi hạn thì nhắc lại từ đầu. */
class DebtDueReminderIT extends FinanceIntegrationTest {

    private static final LocalDate DUE = LocalDate.of(2026, 6, 10);

    @Autowired
    private DebtDueReminderJob job;

    @Autowired
    private LedgerService ledger;

    @Autowired
    private JobRunService jobRuns;

    @Autowired
    private LockProvider lockProvider;

    private final UUID branch = UUID.randomUUID();

    @BeforeEach
    @AfterEach
    void releaseLock() {
        jdbc.update("DELETE FROM shedlock WHERE name = ?", DebtDueReminderJob.JOB);
        if (lockProvider instanceof StorageBasedLockProvider storage) {
            storage.clearCache();
        }
    }

    @Test
    void eachMilestoneIsSentOnceAndRerunsSendNothing() {
        UUID item = item("100", "OPEN");

        assertThat(run(DUE.minusDays(8), item)).isEmpty();
        assertThat(run(DUE.minusDays(5), item)).containsExactly("account_item.due_soon");
        assertThat(job.run(DUE.minusDays(5)).sent()).isZero();
        run(DUE.minusDays(4), item);
        run(DUE, item);
        run(DUE, item);
        // Lỡ ngày quá hạn thứ 1: ngày thứ 3 gửi bù một lần, mốc kế tiếp là ngày thứ 8.
        run(DUE.plusDays(3), item);
        run(DUE.plusDays(7), item);
        assertThat(run(DUE.plusDays(8), item)).containsExactly("account_item.due_soon", "account_item.due_today",
                "account_item.overdue", "account_item.overdue");

        for (String type : List.of("account_item.due_soon", "account_item.due_today", "account_item.overdue")) {
            jdbc.queryForList("SELECT payload::text FROM outbox_event WHERE key = ? AND event_type = ?", String.class,
                    item.toString(), type).forEach(e -> assertThat(EventSchemaCheck.violations(type, e)).isEmpty());
        }
        assertThat(jdbc.queryForList("SELECT payload -> 'payload' ->> 'days' FROM outbox_event WHERE key = ? "
                + "ORDER BY created_at, id", String.class, item.toString())).containsExactly("5", "0", "3", "8");
    }

    @Test
    void settledCancelledAndZeroBalanceItemsAreSkipped() {
        UUID settled = item("0", "SETTLED");
        UUID cancelled = item("100", "CANCELLED");
        UUID zero = item("0", "PARTIAL");
        job.run(DUE);

        for (UUID item : List.of(settled, cancelled, zero)) {
            assertThat(events(item)).isEmpty();
        }
    }

    @Test
    void changingTheDueDateStartsNewReminders() {
        UUID item = item("100", "OPEN");
        LocalDate today = DUE.plusDays(8);
        run(today, item);

        // Hạn mới khiến mốc quá hạn trùng ngày với mốc đã gửi theo hạn cũ: vẫn phải nhắc lại.
        ledger.changeDueDate(internal(sub(), Set.of(), branch), item, DUE.plusDays(7), "Gia hạn");
        run(today, item);
        assertThat(events(item)).filteredOn("account_item.overdue"::equals).hasSize(2);

        // Ghi lại đúng hạn đang có không phải là đổi hạn.
        ledger.changeDueDate(internal(sub(), Set.of(), branch), item, DUE.plusDays(7), "Ghi lại");
        run(today, item);
        assertThat(events(item)).filteredOn("account_item.overdue"::equals).hasSize(2);
    }

    @Test
    void theJobIsRegisteredAndRunsManually() {
        assertThat(jobRuns.runManually(DebtDueReminderJob.JOB, "test").status()).isEqualTo("SUCCESS");
        assertThat(jdbc.queryForObject("SELECT time_zone FROM job_schedule WHERE job_name = ?", String.class,
                DebtDueReminderJob.JOB)).isEqualTo("Asia/Ho_Chi_Minh");
    }

    private List<String> run(LocalDate today, UUID item) {
        DebtDueReminderJob.ReminderRun run = job.run(today);
        assertThat(run.ran()).isTrue();
        assertThat(run.report().failed()).isZero();
        return events(item);
    }

    private List<String> events(UUID item) {
        return jdbc.queryForList("SELECT event_type FROM outbox_event WHERE key = ? AND event_type <> 'audit.entry' "
                + "ORDER BY created_at, id", String.class, item.toString());
    }

    private UUID item(String outstanding, String status) {
        UUID partner = UUID.randomUUID();
        UUID order = insertRefOrder("DH-" + suffix(), partner, branch, "USD", "EXPORT");
        UUID id = insertAccountItem("AR", partner, branch, order, "USD", "100", outstanding, DUE.minusDays(30), null,
                status);
        jdbc.update("UPDATE account_item SET due_date = ? WHERE id = ?", DUE, id);
        return id;
    }
}
