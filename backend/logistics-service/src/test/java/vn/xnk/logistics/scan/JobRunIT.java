package vn.xnk.logistics.scan;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.common.jobs.JobRunService;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * Màn hình cấu hình job của logistics-service. Job quét mã độc không cho "Chạy ngay" (409). Lượt quét không có tệp
 * chờ không ghi lịch sử, nên lịch sử chỉ có các lượt có việc.
 */
class JobRunIT extends LogisticsIntegrationTest {

    private static final String SCAN = LogisticsJobSpecs.SCAN_JOB;

    @Autowired
    private JobRunService jobRuns;

    @BeforeEach
    void clean() {
        jdbc.update("DELETE FROM job_run WHERE job_name = ?", SCAN);
    }

    @Test
    void listingNeedsUserManageAndShowsTheScanJobAsNotManuallyRunnable() throws Exception {
        String denied = register(internal(sub(), Set.of("document:read"), UUID.randomUUID()));
        mvc.perform(get(API + "/jobs").header("Authorization", "Bearer " + denied))
                .andExpect(status().isForbidden());

        String admin = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        mvc.perform(get(API + "/jobs").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == '" + SCAN + "')].service").value("logistics-service"))
                .andExpect(jsonPath("$[?(@.name == '" + SCAN + "')].manualRunnable").value(false));
    }

    @Test
    void runNowIsRefusedForTheScanJob() throws Exception {
        String admin = register(internal(sub(), Set.of("user:manage"), UUID.randomUUID()));
        mvc.perform(post(API + "/jobs/" + SCAN + "/runs").header("Authorization", "Bearer " + admin))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_STATE_TRANSITION"));
    }

    @Test
    void anIdlePollWritesNoHistoryRow() {
        jobRuns.runScheduled(SCAN);

        Integer rows = jdbc.queryForObject("SELECT count(*) FROM job_run WHERE job_name = ?", Integer.class, SCAN);
        assertThat(rows).isZero();
    }
}
