package vn.xnk.finance.batch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.support.StorageBasedLockProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.common.jobs.JobRunService;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * Màn hình cấu hình job (job_run, /api/finance/v1/jobs): chỉ user:manage được xem và chạy, "Chạy ngay" ghi lịch sử,
 * lịch sử phân trang, và khóa ShedLock đang giữ làm job hiện là đang chạy. Không chạy rate-sync ở đây vì nó gọi
 * nhà cung cấp tỷ giá bên ngoài.
 */
class JobRunIT extends FinanceIntegrationTest {

    private static final String REVAL = "ar-ap-revaluation";

    @Autowired
    private LockProvider lockProvider;

    @Autowired
    private JobRunService jobRuns;

    @BeforeEach
    void clean() {
        jdbc.update("DELETE FROM job_run WHERE job_name = ?", REVAL);
        jdbc.update("DELETE FROM shedlock WHERE name = ?", REVAL);
        if (lockProvider instanceof StorageBasedLockProvider storage) {
            storage.clearCache();
        }
    }

    @AfterEach
    void release() {
        jdbc.update("DELETE FROM job_run WHERE job_name = ?", REVAL);
        jdbc.update("DELETE FROM shedlock WHERE name = ?", REVAL);
        if (lockProvider instanceof StorageBasedLockProvider storage) {
            storage.clearCache();
        }
    }

    @Test
    void listingNeedsUserManageAndShowsBothFinanceJobs() throws Exception {
        String denied = register(internal(sub(), Set.of("finance:view", "user:read"), UUID.randomUUID()));
        mvc.perform(get(API + "/jobs").header("Authorization", "Bearer " + denied))
                .andExpect(status().isForbidden());

        String admin = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        mvc.perform(get(API + "/jobs").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == 'exchange-rate-sync')].service").value("finance-service"))
                .andExpect(jsonPath("$[?(@.name == 'ar-ap-revaluation')].manualRunnable").value(true))
                .andExpect(jsonPath("$[?(@.name == 'ar-ap-revaluation')].running").value(false));
    }

    @Test
    void runNowRecordsAManualRunInHistoryWithTheCaller() throws Exception {
        vn.xnk.common.security.AccessContext admin = internal(sub(), Set.of("user:manage"), UUID.randomUUID());
        String token = register(admin);

        mvc.perform(post(API + "/jobs/" + REVAL + "/runs").header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.jobName").value(REVAL))
                .andExpect(jsonPath("$.trigger").value("MANUAL"))
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.triggeredBy").value(admin.userId().toString()));

        mvc.perform(get(API + "/jobs/" + REVAL + "/runs").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].status").value("SUCCESS"))
                .andExpect(jsonPath("$.items[0].trigger").value("MANUAL"));

        mvc.perform(get(API + "/jobs").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == 'ar-ap-revaluation')].lastRun.status").value("SUCCESS"));
    }

    @Test
    void aRunFromTheScheduleIsRecordedWithTheScheduledTrigger() {
        jobRuns.runScheduled(ArApRevaluationJob.JOB);

        String trigger = jdbc.queryForObject("SELECT trigger_type FROM job_run WHERE job_name = ? "
                + "ORDER BY started_at DESC LIMIT 1", String.class, REVAL);
        assertThat(trigger).isEqualTo("SCHEDULED");
    }

    @Test
    void historyIsPagedNewestFirst() throws Exception {
        Instant base = Instant.now().minusSeconds(3600);
        for (int i = 0; i < 3; i++) {
            jdbc.update("INSERT INTO job_run (id, job_name, trigger_type, status, started_at, finished_at, "
                    + "processed_count, failed_count, triggered_by) VALUES (?, ?, 'SCHEDULED', 'SUCCESS', ?, ?, ?, 0, NULL)",
                    UUID.randomUUID(), REVAL, Timestamp.from(base.plusSeconds(i * 60L)),
                    Timestamp.from(base.plusSeconds(i * 60L + 5)), i);
        }
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));

        mvc.perform(get(API + "/jobs/" + REVAL + "/runs?page=0&size=2").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].processed").value(2));

        mvc.perform(get(API + "/jobs/" + REVAL + "/runs?page=1&size=2").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].processed").value(0));
    }

    @Test
    void runNowIsRejectedWhileTheLockIsHeldOrARunIsStillRunning() throws Exception {
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        jdbc.update("INSERT INTO shedlock (name, lock_until, locked_at, locked_by) "
                + "VALUES (?, now() + interval '1 hour', now(), 'other-instance')", REVAL);

        mvc.perform(get(API + "/jobs").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == 'ar-ap-revaluation')].running").value(true));
        mvc.perform(post(API + "/jobs/" + REVAL + "/runs").header("Authorization", "Bearer " + token))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_STATE_TRANSITION"));
    }

    @Test
    void unknownJobIsNotFound() throws Exception {
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        mvc.perform(get(API + "/jobs/khong-co-job/runs").header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
    }

}
