package vn.xnk.common.jobs;

import java.time.Instant;

/**
 * Một job trong danh sách và tóm tắt. {@code running} đọc từ khóa ShedLock và từ lần chạy đang ghi dở trong job_run.
 * {@code lastRun} là lần ghi lịch sử gần nhất (null nếu chưa có). {@code consecutiveFailures} đếm các lần
 * thất bại liên tiếp tính từ lần gần nhất (lần SKIPPED không tính). {@code failureAlert} là true khi số đó
 * đạt ngưỡng cảnh báo. {@code nextRunAt} là lần chạy theo lịch kế tiếp, null khi job tắt.
 */
public record JobSummary(String name, String displayName, String service, String cron, String timeZone,
        boolean enabled, String defaultCron, boolean manualRunnable, boolean running, JobRunView lastRun,
        int consecutiveFailures, boolean failureAlert, Instant nextRunAt) {
}
