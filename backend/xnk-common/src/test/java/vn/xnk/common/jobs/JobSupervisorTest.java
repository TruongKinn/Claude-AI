package vn.xnk.common.jobs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.common.batch.BatchSupport;

/** Giám sát: đánh dấu run treo (quá thời gian), và liệt kê job đạt ngưỡng thất bại liên tiếp. */
class JobSupervisorTest {

    private static final Instant NOW = Instant.parse("2026-12-19T10:00:00Z");
    private static final JobSpec SPEC = new JobSpec("job-a", "Job A", "finance-service", "0 0 1 * * *",
            "Asia/Ho_Chi_Minh", null, true, true, () -> JobOutcome.completed(0, 0, null));

    private final JobSpecRegistry registry = mock(JobSpecRegistry.class);
    private final JobRunStore store = mock(JobRunStore.class);
    private final JobRunService jobRuns = mock(JobRunService.class);
    private final BatchSupport batch = mock(BatchSupport.class);

    private JobSupervisor supervisor(boolean enabled) {
        when(registry.all()).thenReturn(List.of(SPEC));
        return new JobSupervisor(registry, store, jobRuns,
                new JobProperties(true, enabled, Duration.ofHours(2), 3, "xnk.finance.v1"), batch);
    }

    @Test
    void aRunPastTheMaxDurationIsMarkedFailedAndRoutedThroughTheStreakCheck() {
        UUID stuckId = UUID.randomUUID();
        when(store.markStuck(any(), any(), anyString()))
                .thenReturn(List.of(new JobRunStore.StuckRun(stuckId, "job-a")));
        when(store.consecutiveFailures(eq("job-a"), anyInt())).thenReturn(1);

        JobSupervisor.SupervisionReport report = supervisor(true).superviseOnce(NOW);

        verify(store).markStuck(eq(NOW.minus(Duration.ofHours(2))), eq(NOW), anyString());
        verify(jobRuns).onRunFailed("job-a", stuckId);
        assertThat(report.stuckRuns()).isEqualTo(1);
        assertThat(report.alertingJobs()).isEmpty();
    }

    @Test
    void aJobAtTheFailureThresholdIsListedAsAlerting() {
        when(store.markStuck(any(), any(), anyString())).thenReturn(List.of());
        when(store.consecutiveFailures(eq("job-a"), anyInt())).thenReturn(3);

        JobSupervisor.SupervisionReport report = supervisor(true).superviseOnce(NOW);

        assertThat(report.stuckRuns()).isZero();
        assertThat(report.alertingJobs()).containsExactly("job-a");
    }

    @Test
    void aDisabledSupervisorDoesNothingOnItsSchedule() {
        supervisor(false).supervise();

        verifyNoInteractions(batch, store, jobRuns);
    }
}
