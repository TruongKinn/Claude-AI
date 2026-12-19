package vn.xnk.common.jobs;

import java.util.List;
import org.springframework.stereotype.Service;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;

/** Đọc cho màn hình quản trị: danh sách, tóm tắt và lịch sử chạy có lọc. Không thay đổi trạng thái job. */
@Service
public class JobAdminService {

    static final int MAX_PAGE_SIZE = 100;

    private final JobSpecRegistry registry;
    private final JobRunStore store;
    private final JobRunService jobRuns;
    private final JobScheduleService schedules;
    private final JobProperties properties;

    public JobAdminService(JobSpecRegistry registry, JobRunStore store, JobRunService jobRuns,
            JobScheduleService schedules, JobProperties properties) {
        this.registry = registry;
        this.store = store;
        this.jobRuns = jobRuns;
        this.schedules = schedules;
        this.properties = properties;
    }

    public List<JobSummary> list() {
        return registry.all().stream().map(this::summary).toList();
    }

    public JobSummary summary(String name) {
        return summary(registry.require(name));
    }

    /**
     * Lịch sử chạy có lọc theo trạng thái và khoảng thời gian (started_at), mới nhất trước.
     *
     * @throws ApiException VALIDATION_ERROR nếu {@code from} không trước {@code to}
     */
    public OffsetPage<JobRunView> history(JobRunQuery query) {
        registry.require(query.job());
        if (query.from() != null && query.to() != null && !query.from().isBefore(query.to())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Khoảng thời gian không hợp lệ: from phải trước to");
        }
        int size = Math.max(1, Math.min(query.size(), MAX_PAGE_SIZE));
        int page = Math.max(0, query.page());
        return store.history(new JobRunQuery(query.job(), query.status(), query.from(), query.to(), page, size));
    }

    private JobSummary summary(JobSpec spec) {
        JobScheduleView schedule = schedules.view(spec.name());
        int streak = store.consecutiveFailures(spec.name(), JobRunService.STREAK_CAP);
        return new JobSummary(spec.name(), spec.displayName(), spec.serviceName(), schedule.cron(),
                schedule.timeZone(), schedule.enabled(), spec.defaultCron(), spec.manualRunnable(),
                jobRuns.isRunning(spec), store.latest(spec.name()).orElse(null), streak,
                streak >= properties.failureAlertThreshold(), schedule.nextRunAt());
    }

    /** Lịch sử thay đổi lịch của job, mới nhất trước. */
    public OffsetPage<JobScheduleChange> scheduleHistory(String name, int page, int size) {
        return schedules.history(name, page, size);
    }
}
