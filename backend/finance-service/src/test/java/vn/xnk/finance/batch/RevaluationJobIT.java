package vn.xnk.finance.batch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.support.StorageBasedLockProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * Tính lại công nợ AR/AP (FR-023, FR-037): mỗi lần chạy ghi chênh lệch có truy vết, chạy đồng thời lần hai bị từ chối
 * 409, và chạy lại tiếp tục từ điểm dừng. Mỗi test dùng một đồng tiền riêng để tỷ giá trong ngày không lẫn giữa các test.
 */
class RevaluationJobIT extends FinanceIntegrationTest {

    private static final String JOB = "ar-ap-revaluation";
    private static final UUID FIRST = UUID.fromString("00000000-0000-0000-0000-00000000a001");
    private static final UUID SECOND = UUID.fromString("00000000-0000-0000-0000-00000000a002");

    @Autowired
    private ArApRevaluationJob job;

    @Autowired
    private LockProvider lockProvider;

    @AfterEach
    void releaseLock() {
        jdbc.update("DELETE FROM shedlock WHERE name = ?", JOB);
        // ShedLock nhớ trong bộ nhớ các khóa đã có dòng (LockRecordRegistry). Xóa dòng từ bên ngoài mà không xóa bộ
        // nhớ đệm này khiến lần khóa sau chỉ thử UPDATE (không INSERT) và bị coi là đang giữ khóa.
        if (lockProvider instanceof StorageBasedLockProvider storage) {
            storage.clearCache();
        }
    }

    @Test
    void recordsATraceableEntryWithOldAndNewRateAndDoesNotDuplicateOnRerun() {
        LocalDate today = LocalDate.now(BusinessDates.ZONE);
        UUID partner = UUID.randomUUID();
        UUID branch = UUID.randomUUID();
        UUID yesterdayRate = insertExchangeRate("EUR", today.minusDays(1), "25000", false);
        UUID todayRate = insertExchangeRate("EUR", today, "25500", false);
        UUID item = insertAccountItem("AR", partner, branch, null, "EUR", "100.00", "100.00", today.minusDays(1),
                yesterdayRate, "OPEN");

        ArApRevaluationJob.RevaluationRun first = job.run(today);
        ArApRevaluationJob.RevaluationRun second = job.run(today);

        assertThat(first.ran()).isTrue();
        assertThat(second.ran()).isTrue();
        java.util.Map<String, Object> entry = entryFor(item, today);
        assertThat(entry.get("old_rate_id")).isEqualTo(yesterdayRate);
        assertThat(entry.get("new_rate_id")).isEqualTo(todayRate);
        assertThat(dec(entry.get("diff_base_amount")).setScale(2)).isEqualByComparingTo("50000.00");
        assertThat(count("SELECT COUNT(*) FROM revaluation_entry WHERE account_item_id = ?", item)).isEqualTo(1L);
    }

    @Test
    void aSecondRunWhileTheLockIsHeldIsRejectedWithConflict() throws Exception {
        jdbc.update("INSERT INTO shedlock (name, lock_until, locked_at, locked_by) "
                + "VALUES (?, now() + interval '1 hour', now(), 'other-instance')", JOB);
        String token = register(internal(sub(), Set.of("finance:revalue"), UUID.randomUUID()));

        mvc.perform(post(API + "/revaluations")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_STATE_TRANSITION"));
    }

    @Test
    void rerunResumesFromTheCheckpointInsteadOfTheStart() {
        LocalDate today = LocalDate.now(BusinessDates.ZONE);
        UUID partner = UUID.randomUUID();
        UUID branch = UUID.randomUUID();
        UUID yesterdayRate = insertExchangeRate("GBP", today.minusDays(1), "30000", false);
        insertExchangeRate("GBP", today, "30100", false);
        // Hai khoản liền kề trong thứ tự id (id cố định, không có khoản ngẫu nhiên nào nằm giữa).
        insertAccountItemWithId(FIRST, "AR", partner, branch, null, "GBP", "10.00", "10.00", today.minusDays(1),
                yesterdayRate, "OPEN");
        insertAccountItemWithId(SECOND, "AR", partner, branch, null, "GBP", "10.00", "10.00", today.minusDays(1),
                yesterdayRate, "OPEN");
        List<UUID> open = openItemIds();
        int secondIndex = open.indexOf(SECOND);
        assertThat(open.indexOf(FIRST)).isEqualTo(secondIndex - 1);

        // Lần chạy trước dừng khi đã xử lý xong vị trí đầu, nên chạy lại phải bắt đầu tại vị trí của SECOND.
        jdbc.update("INSERT INTO batch_checkpoint (job_name, run_key, next_index, status) VALUES (?, ?, ?, 'RUNNING') "
                + "ON CONFLICT (job_name, run_key) DO UPDATE SET next_index = EXCLUDED.next_index, status = 'RUNNING'",
                JOB, today.toString(), secondIndex);

        ArApRevaluationJob.RevaluationRun run = job.run(today);

        assertThat(run.report().startIndex()).isEqualTo(secondIndex);
        assertThat(entryFor(FIRST, today)).isNull();
        assertThat(entryFor(SECOND, today)).isNotNull();
        String status = jdbc.queryForObject("SELECT status FROM batch_checkpoint WHERE job_name = ? AND run_key = ?",
                String.class, JOB, today.toString());
        assertThat(status).isEqualTo("DONE");
    }

    private List<UUID> openItemIds() {
        List<UUID> ids = new ArrayList<>();
        // Số dư được mã hóa: lọc > 0 trong Java, không trong SQL.
        jdbc.queryForList("SELECT id, outstanding_amount FROM account_item WHERE status IN ('OPEN', 'PARTIAL') "
                + "AND currency <> 'VND' ORDER BY id").forEach(row -> {
                    if (dec(row.get("outstanding_amount")).signum() > 0) {
                        ids.add((UUID) row.get("id"));
                    }
                });
        return ids;
    }

    private java.util.Map<String, Object> entryFor(UUID item, LocalDate runDate) {
        List<java.util.Map<String, Object>> rows = jdbc.queryForList(
                "SELECT old_rate_id, new_rate_id, diff_base_amount FROM revaluation_entry "
                        + "WHERE account_item_id = ? AND run_date = ?", item, runDate);
        return rows.isEmpty() ? null : rows.get(0);
    }
}
