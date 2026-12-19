package vn.xnk.logistics.scan;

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
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/** Lịch quét mã độc có thể sửa: quyền user:manage, chu kỳ tối thiểu 5 giây, và lịch sử thay đổi. */
class JobScheduleIT extends LogisticsIntegrationTest {

    private static final String SCAN = "malware-scan-pending";
    private static final String DEFAULT_CRON = "*/5 * * * * *";
    private static final String TZ = "Asia/Ho_Chi_Minh";

    @BeforeEach
    @AfterEach
    void restoreDefaultSchedule() {
        jdbc.update("DELETE FROM job_schedule_history WHERE job_name = ?", SCAN);
        jdbc.update("DELETE FROM job_schedule WHERE job_name = ?", SCAN);
    }

    @Test
    void theScanScheduleIsReadableAndOnlyUserManageCanChangeIt() throws Exception {
        String denied = register(internal(sub(), Set.of("document:view", "user:read"), UUID.randomUUID()));
        mvc.perform(put(API + "/jobs/" + SCAN + "/schedule").header("Authorization", "Bearer " + denied)
                        .contentType("application/json")
                        .content("{\"cron\":\"*/10 * * * * *\",\"timeZone\":\"" + TZ + "\",\"enabled\":true}"))
                .andExpect(status().isForbidden());

        String admin = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        mvc.perform(get(API + "/jobs/" + SCAN + "/schedule").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cron").value(DEFAULT_CRON))
                .andExpect(jsonPath("$.enabled").value(true));
    }

    @Test
    void aScheduleFasterThanFiveSecondsIsRejectedAndAValidOneIsRecorded() throws Exception {
        String token = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));

        mvc.perform(put(API + "/jobs/" + SCAN + "/schedule").header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cron\":\"* * * * * *\",\"timeZone\":\"" + TZ + "\",\"enabled\":true}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mvc.perform(put(API + "/jobs/" + SCAN + "/schedule").header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content("{\"cron\":\"*/10 * * * * *\",\"timeZone\":\"" + TZ
                                + "\",\"enabled\":true,\"reason\":\"Giảm tải lúc cao điểm\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cron").value("*/10 * * * * *"));

        mvc.perform(get(API + "/jobs/" + SCAN + "/schedule/history").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].oldCron").value(DEFAULT_CRON))
                .andExpect(jsonPath("$.items[0].newCron").value("*/10 * * * * *"))
                .andExpect(jsonPath("$.items[0].reason").value("Giảm tải lúc cao điểm"));
    }
}
