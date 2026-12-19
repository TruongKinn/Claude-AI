package vn.xnk.common.jobs;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import vn.xnk.common.jobs.DynamicJobScheduler.Registration;

/** Đăng ký lại lịch lúc chạy: thay thế đăng ký cũ, tắt hủy hẳn, và không chạy chồng lên chính nó. */
class DynamicJobSchedulerTest {

    private final JobRunService jobRuns = mock(JobRunService.class);
    private final DynamicJobScheduler scheduler = new DynamicJobScheduler(jobRuns);

    @AfterEach
    void stop() {
        scheduler.destroy();
    }

    @Test
    void reschedulingReplacesTheRegistrationAndTheNewCronFires() throws Exception {
        scheduler.reschedule("job-a", "0 0 1 * * *", "Asia/Ho_Chi_Minh", true);
        assertThat(scheduler.registration("job-a"))
                .contains(new Registration("0 0 1 * * *", "Asia/Ho_Chi_Minh"));

        scheduler.reschedule("job-a", "* * * * * *", "UTC", true);
        assertThat(scheduler.registration("job-a")).contains(new Registration("* * * * * *", "UTC"));

        verify(jobRuns, Mockito.timeout(5_000).atLeastOnce()).runScheduled("job-a");
    }

    @Test
    void disablingRemovesTheRegistrationAndStopsFiring() throws Exception {
        scheduler.reschedule("job-b", "* * * * * *", "UTC", true);
        verify(jobRuns, Mockito.timeout(5_000).atLeastOnce()).runScheduled("job-b");

        scheduler.reschedule("job-b", "* * * * * *", "UTC", false);
        assertThat(scheduler.registration("job-b")).isEmpty();

        Thread.sleep(300);
        int callsAfterDisable = Mockito.mockingDetails(jobRuns).getInvocations().size();
        Thread.sleep(2_200);
        assertThat(Mockito.mockingDetails(jobRuns).getInvocations().size()).isEqualTo(callsAfterDisable);
    }

    @Test
    void aFireIsSkippedWhileThePreviousRunOfTheSameJobIsStillRunning() throws Exception {
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        AtomicInteger calls = new AtomicInteger();
        when(jobRuns.runScheduled("job-c")).thenAnswer(inv -> {
            calls.incrementAndGet();
            entered.countDown();
            release.await(10, TimeUnit.SECONDS);
            return null;
        });
        try {
            scheduler.reschedule("job-c", "* * * * * *", "UTC", true);
            assertThat(entered.await(5, TimeUnit.SECONDS)).isTrue();
            Thread.sleep(2_200);
            assertThat(calls.get()).isEqualTo(1);
            verify(jobRuns, times(1)).runScheduled("job-c");
        } finally {
            release.countDown();
        }
        verify(jobRuns, atLeastOnce()).runScheduled("job-c");
    }
}
