package vn.xnk.finance.batch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.xnk.finance.support.FinanceIntegrationTest;

/** Sửa lịch job qua API: quyền user:manage, kiểm tra cron/múi giờ, ghi job_schedule_history và đọc lại. */
class JobScheduleIT extends FinanceIntegrationTest {

    private static final String REVAL = "ar-ap-revaluation";
    private static final String DEFAULT_CRON = "0 0 1 * * *";
    private static final String TZ = "Asia/Ho_Chi_Minh";

    @BeforeEach
    @AfterEach
    void restoreDefaultSchedule() {
        jdbc.update("DELETE FROM job_schedule_history WHERE job_name = ?", REVAL);
        jdbc.update("DELETE FROM job_schedule WHERE job_name = ?", REVAL);
    }

    @Test
    void onlyUserManageCanChangeASchedule() throws Exception {
        String denied = register(internal(sub(), Set.of("finance:view", "user:read"), UUID.randomUUID()));
        mvc.perform(put(API + "/jobs/" + REVAL + "/schedule").header("Authorization", "Bearer " + denied)
                        .contentType("application/json")
                        .content("{\"cron\":\"0 30 2 * * *\",\"timeZone\":\"" + TZ + "\",\"enabled\":true}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void anInvalidCronOrZoneIsRejectedWith422AndNothingIsSaved() throws Exception {
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));

        mvc.perform(put(API + "/jobs/" + REVAL + "/schedule").header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cron\":\"0 0 1\",\"timeZone\":\"" + TZ + "\",\"enabled\":true}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mvc.perform(put(API + "/jobs/" + REVAL + "/schedule").header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cron\":\"0 30 2 * * *\",\"timeZone\":\"Mars/Olympus\",\"enabled\":true}"))
                .andExpect(status().isUnprocessableEntity());

        assertThat(jdbc.queryForObject("SELECT count(*) FROM job_schedule_history WHERE job_name = ?", Long.class,
                REVAL)).isZero();
    }

    @Test
    void aChangedScheduleIsSavedReadBackAndRecordedWithOldAndNewValues() throws Exception {
        vn.xnk.common.security.AccessContext admin = internal(sub(), Set.of("user:manage"), UUID.randomUUID());
        String token = register(admin);

        mvc.perform(get(API + "/jobs/" + REVAL + "/schedule").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cron").value(DEFAULT_CRON))
                .andExpect(jsonPath("$.defaultCron").value(DEFAULT_CRON))
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.nextRunAt").isNotEmpty());

        mvc.perform(put(API + "/jobs/" + REVAL + "/schedule").header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cron\":\"0 30 2 * * *\",\"timeZone\":\"" + TZ
                                + "\",\"enabled\":true,\"reason\":\"Dời sang 02:30 theo ca đêm\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cron").value("0 30 2 * * *"))
                .andExpect(jsonPath("$.updatedBy").value(admin.userId().toString()));

        mvc.perform(get(API + "/jobs/" + REVAL + "/schedule/history").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].oldCron").value(DEFAULT_CRON))
                .andExpect(jsonPath("$.items[0].newCron").value("0 30 2 * * *"))
                .andExpect(jsonPath("$.items[0].oldEnabled").value(true))
                .andExpect(jsonPath("$.items[0].newEnabled").value(true))
                .andExpect(jsonPath("$.items[0].reason").value("Dời sang 02:30 theo ca đêm"));

        mvc.perform(put(API + "/jobs/" + REVAL + "/schedule").header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cron\":\"0 30 2 * * *\",\"timeZone\":\"" + TZ + "\",\"enabled\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false))
                .andExpect(jsonPath("$.nextRunAt").isEmpty());

        assertThat(jdbc.queryForObject("SELECT count(*) FROM job_schedule_history WHERE job_name = ?", Long.class,
                REVAL)).isEqualTo(2);
    }

    @Test
    void aNoOpSaveDoesNotWriteHistory() throws Exception {
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        mvc.perform(put(API + "/jobs/" + REVAL + "/schedule").header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cron\":\"" + DEFAULT_CRON + "\",\"timeZone\":\"" + TZ + "\",\"enabled\":true}"))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM job_schedule_history WHERE job_name = ?", Long.class,
                REVAL)).isZero();
    }
}
