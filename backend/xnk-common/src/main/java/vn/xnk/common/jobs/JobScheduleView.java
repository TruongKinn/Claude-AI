package vn.xnk.common.jobs;

import java.time.Instant;

/**
 * Lịch hiện hành của một job. {@code updatedBy} là null nếu lịch chưa từng được sửa qua API (đang dùng mặc định).
 * {@code nextRunAt} là lần chạy kế tiếp theo lịch hiện hành, null khi job tắt.
 */
public record JobScheduleView(String name, String cron, String timeZone, boolean enabled, String updatedBy,
        Instant updatedAt, String defaultCron, String defaultTimeZone, Instant nextRunAt) {
}
