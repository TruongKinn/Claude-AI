package vn.xnk.trade.jobs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.xnk.trade.lc.LcDeadlineReminderJob;
import vn.xnk.trade.support.TradeIntegrationTest;

/** Màn hình cấu hình job của trade-service: danh sách, "Chạy ngay", khóa, sửa lịch và lịch sử. */
class JobRunIT extends TradeIntegrationTest {

    private static final String JOB = LcDeadlineReminderJob.JOB;

    private String admin;

    @BeforeEach
    void fixtures() {
        clean();
        admin = register(internalContext("QUAN_TRI", Set.of(UUID.randomUUID()), Set.of(), Map.of()));
    }

    @AfterEach
    void clean() {
        jdbc.update("DELETE FROM job_run WHERE job_name = ?", JOB);
        jdbc.update("DELETE FROM job_schedule_history WHERE job_name = ?", JOB);
        jdbc.update("DELETE FROM job_schedule WHERE job_name = ?", JOB);
        // Không xóa dòng khóa: ShedLock nhớ tên khóa đã tạo và chỉ UPDATE, mất dòng thì không bao giờ giành lại được.
        jdbc.update("UPDATE shedlock SET lock_until = now() - interval '2 days' WHERE name = ?",
                LcDeadlineReminderJob.LOCK);
    }

    @Test
    void theReminderIsListedWithItsMorningScheduleForAdminsOnly() throws Exception {
        mvc.perform(get(API + "/jobs").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == '" + JOB + "')].service").value("trade-service"))
                .andExpect(jsonPath("$[?(@.name == '" + JOB + "')].manualRunnable").value(true))
                .andExpect(jsonPath("$[?(@.name == '" + JOB + "')].cron").value("0 30 7 * * *"))
                .andExpect(jsonPath("$[?(@.name == '" + JOB + "')].timeZone").value("Asia/Ho_Chi_Minh"));

        String clerk = register(internalContext("NV_CHUNG_TU", Set.of(UUID.randomUUID()), Set.of(), Map.of()));
        mvc.perform(get(API + "/jobs").header("Authorization", "Bearer " + clerk)).andExpect(status().isForbidden());
    }

    @Test
    void runNowWritesAHistoryRowAndIsRefusedWhileAnotherInstanceHoldsTheLock() throws Exception {
        mvc.perform(post(API + "/jobs/" + JOB + "/runs").header("Authorization", "Bearer " + admin))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("SUCCESS"));
        mvc.perform(get(API + "/jobs/" + JOB + "/runs").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1));

        assertThat(jdbc.update("UPDATE shedlock SET lock_until = now() + interval '1 day', locked_by = 'other' "
                + "WHERE name = ?", LcDeadlineReminderJob.LOCK)).isEqualTo(1);
        mvc.perform(post(API + "/jobs/" + JOB + "/runs").header("Authorization", "Bearer " + admin))
                .andExpect(status().isConflict());
    }

    @Test
    void aChangedScheduleIsStoredWithItsHistory() throws Exception {
        mvc.perform(put(API + "/jobs/" + JOB + "/schedule").header("Authorization", "Bearer " + admin)
                        .contentType("application/json")
                        .content(json("cron", "0 0 6 * * *", "timeZone", "Asia/Ho_Chi_Minh", "enabled", true,
                                "reason", "Sớm hơn")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cron").value("0 0 6 * * *"));

        mvc.perform(get(API + "/jobs/" + JOB + "/schedule/history").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].oldCron").value("0 30 7 * * *"));
        assertThat(jdbc.queryForObject("SELECT cron FROM job_schedule WHERE job_name = ?", String.class, JOB))
                .isEqualTo("0 0 6 * * *");
    }
}
