package vn.xnk.common.jobs;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.xnk.common.batch.BatchSupport;

/**
 * Giám sát job định kỳ của service, chạy mỗi {@code xnk.jobs.supervisor-interval} dưới khóa ShedLock riêng:
 * <ul>
 *   <li>đánh dấu FAILED các run RUNNING đã quá {@code xnk.jobs.max-run-duration} (tiến trình chết giữa chừng);
 *       việc xét ngưỡng thất bại liên tiếp đi qua {@link JobRunService#onRunFailed};</li>
 *   <li>ghi cảnh báo (log WARN) cho job thất bại liên tiếp đạt ngưỡng. Sự kiện job.failed chỉ phát một lần cho
 *       mỗi lần thất bại, không phát lại mỗi chu kỳ giám sát.</li>
 * </ul>
 * Run được đánh dấu treo vẫn có thể còn chạy trong tiến trình; khi nó kết thúc, trạng thái thực tế ghi đè lên.
 */
@Component
public class JobSupervisor {

    private static final Logger log = LoggerFactory.getLogger(JobSupervisor.class);
    static final String LOCK_NAME = "job-supervisor";
    static final Duration LOCK_AT_MOST = Duration.ofMinutes(5);

    /** Kết quả một chu kỳ giám sát: số run bị đánh dấu treo và các job đang trên ngưỡng cảnh báo. */
    public record SupervisionReport(int stuckRuns, List<String> alertingJobs) {
    }

    private final JobSpecRegistry registry;
    private final JobRunStore store;
    private final JobRunService jobRuns;
    private final JobProperties properties;
    private final BatchSupport batch;

    public JobSupervisor(JobSpecRegistry registry, JobRunStore store, JobRunService jobRuns, JobProperties properties,
            BatchSupport batch) {
        this.registry = registry;
        this.store = store;
        this.jobRuns = jobRuns;
        this.properties = properties;
        this.batch = batch;
    }

    @Scheduled(fixedDelayString = "${xnk.jobs.supervisor-interval:PT1M}",
            initialDelayString = "${xnk.jobs.supervisor-interval:PT1M}")
    public void supervise() {
        if (!properties.supervisorEnabled()) {
            return;
        }
        batch.runExclusively(LOCK_NAME, LOCK_AT_MOST, () -> superviseOnce(Instant.now()));
    }

    /** Một chu kỳ giám sát tại thời điểm {@code now}. Tách riêng để kiểm thử không cần chờ lịch. */
    public SupervisionReport superviseOnce(Instant now) {
        Instant cutoff = now.minus(properties.maxRunDuration());
        String message = "Quá thời gian cho phép (" + properties.maxRunDuration() + "), giám sát đánh dấu lỗi";
        List<JobRunStore.StuckRun> stuck = store.markStuck(cutoff, now, message);
        for (JobRunStore.StuckRun run : stuck) {
            log.warn("Giám sát: job {} có run {} quá thời gian, đánh dấu FAILED", run.jobName(), run.id());
            jobRuns.onRunFailed(run.jobName(), run.id());
        }
        List<String> alerting = new ArrayList<>();
        for (JobSpec spec : registry.all()) {
            int streak = store.consecutiveFailures(spec.name(), JobRunService.STREAK_CAP);
            if (streak >= properties.failureAlertThreshold()) {
                alerting.add(spec.name());
                log.warn("Cảnh báo: job {} thất bại {} lần liên tiếp", spec.name(), streak);
            }
        }
        return new SupervisionReport(stuck.size(), List.copyOf(alerting));
    }
}
