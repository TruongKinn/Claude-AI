package vn.xnk.common.jobs;

import java.time.Instant;
import java.util.UUID;

/** Một lần thay đổi lịch (job_schedule_history). Giá trị cũ là null với lần sửa đầu tiên khi chưa có dòng lịch. */
public record JobScheduleChange(UUID id, String jobName, String oldCron, String newCron, String oldTimeZone,
        String newTimeZone, Boolean oldEnabled, boolean newEnabled, String changedBy, Instant changedAt,
        String reason) {
}
