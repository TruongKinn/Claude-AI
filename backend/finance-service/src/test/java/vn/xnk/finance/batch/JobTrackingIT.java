package vn.xnk.finance.batch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.support.StorageBasedLockProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.common.jobs.JobSupervisor;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * Theo dõi chạy đầy đủ: lọc lịch sử theo trạng thái và thời gian, tóm tắt (thất bại liên tiếp, lịch kế tiếp),
 * và giám sát đánh dấu run treo rồi phát job.failed qua outbox khi chạm ngưỡng.
 */
class JobTrackingIT extends FinanceIntegrationTest {

    private static final String REVAL = "ar-ap-revaluation";
    private static final String TOPIC = "xnk.finance.v1";

    @Autowired
    private LockProvider lockProvider;

    @Autowired
    private JobSupervisor supervisor;

    @BeforeEach
    @AfterEach
    void clean() {
        jdbc.update("DELETE FROM job_run WHERE job_name = ?", REVAL);
        jdbc.update("DELETE FROM shedlock WHERE name = ?", REVAL);
        jdbc.update("DELETE FROM outbox_event WHERE event_type = 'job.failed'");
        if (lockProvider instanceof StorageBasedLockProvider storage) {
            storage.clearCache();
        }
    }

    private void insertRun(UUID id, String status, Instant startedAt) {
        jdbc.update("INSERT INTO job_run (id, job_name, trigger_type, status, started_at, finished_at, processed_count, "
                + "failed_count, triggered_by) VALUES (?, ?, 'SCHEDULED', ?, ?, ?, 0, 0, NULL)", id, REVAL, status,
                Timestamp.from(startedAt), Timestamp.from(startedAt.plusSeconds(5)));
    }

    @Test
    void historyCanBeFilteredByStatusAndTimeRange() throws Exception {
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        Instant base = Instant.now().minusSeconds(7200);
        insertRun(UUID.randomUUID(), "SUCCESS", base);
        insertRun(UUID.randomUUID(), "FAILED", base.plusSeconds(60));
        insertRun(UUID.randomUUID(), "SUCCESS", base.plusSeconds(120));

        mvc.perform(get(API + "/jobs/" + REVAL + "/runs").param("status", "FAILED")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].status").value("FAILED"));

        mvc.perform(get(API + "/jobs/" + REVAL + "/runs")
                        .param("from", base.plusSeconds(30).toString())
                        .param("to", base.plusSeconds(100).toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].status").value("FAILED"));

        mvc.perform(get(API + "/jobs/" + REVAL + "/runs")
                        .param("from", base.plusSeconds(100).toString())
                        .param("to", base.plusSeconds(30).toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void summaryShowsConsecutiveFailuresAlertAndNextRun() throws Exception {
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        Instant base = Instant.now().minusSeconds(7200);
        insertRun(UUID.randomUUID(), "SUCCESS", base);
        insertRun(UUID.randomUUID(), "FAILED", base.plusSeconds(60));
        insertRun(UUID.randomUUID(), "FAILED", base.plusSeconds(120));
        insertRun(UUID.randomUUID(), "FAILED", base.plusSeconds(180));

        mvc.perform(get(API + "/jobs/" + REVAL + "/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(REVAL))
                .andExpect(jsonPath("$.consecutiveFailures").value(3))
                .andExpect(jsonPath("$.failureAlert").value(true))
                .andExpect(jsonPath("$.lastRun.status").value("FAILED"))
                .andExpect(jsonPath("$.nextRunAt").isNotEmpty());
    }

    @Test
    void aRunLeftRunningPastTheLimitIsMarkedFailedAndRaisesJobFailedAtTheThreshold() throws Exception {
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        Instant now = Instant.now();
        insertRun(UUID.randomUUID(), "FAILED", now.minusSeconds(3600));
        insertRun(UUID.randomUUID(), "FAILED", now.minusSeconds(7200));
        UUID stuck = UUID.randomUUID();
        jdbc.update("INSERT INTO job_run (id, job_name, trigger_type, status, started_at, triggered_by) "
                + "VALUES (?, ?, 'SCHEDULED', 'RUNNING', ?, NULL)", stuck, REVAL,
                Timestamp.from(now.minus(Duration.ofHours(3))));

        JobSupervisor.SupervisionReport report = supervisor.superviseOnce(now);

        assertThat(report.stuckRuns()).isEqualTo(1);
        assertThat(report.alertingJobs()).contains(REVAL);
        assertThat(jdbc.queryForObject("SELECT status FROM job_run WHERE id = ?", String.class, stuck))
                .isEqualTo("FAILED");
        assertThat(jdbc.queryForObject("SELECT error_message FROM job_run WHERE id = ?", String.class, stuck))
                .contains("Quá thời gian");

        assertThat(jdbc.queryForObject("SELECT count(*) FROM outbox_event WHERE event_type = 'job.failed' "
                + "AND topic = ? AND key = ?", Long.class, TOPIC, stuck.toString())).isEqualTo(1);
        // Cột payload của outbox là phong bì đầy đủ; nội dung nghiệp vụ nằm trong khóa "payload".
        assertThat(jdbc.queryForObject("SELECT payload -> 'payload' ->> 'jobName' FROM outbox_event WHERE key = ?",
                String.class, stuck.toString())).isEqualTo(REVAL);
        assertThat(jdbc.queryForObject("SELECT payload ->> 'eventType' FROM outbox_event WHERE key = ?", String.class,
                stuck.toString())).isEqualTo("job.failed");

        // Chu kỳ giám sát tiếp theo không phát lại: không còn run treo, sự kiện đã có.
        supervisor.superviseOnce(now.plusSeconds(60));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM outbox_event WHERE event_type = 'job.failed' "
                + "AND key = ?", Long.class, stuck.toString())).isEqualTo(1);

        mvc.perform(get(API + "/jobs/" + REVAL + "/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.consecutiveFailures").value(3));
    }
}
