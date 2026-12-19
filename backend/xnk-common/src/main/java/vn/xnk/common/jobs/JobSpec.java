package vn.xnk.common.jobs;

import java.util.function.Supplier;

/**
 * Mô tả một job: tên, lịch mặc định và logic. Lịch thực tế nằm trong bảng job_schedule và có thể sửa qua API;
 * {@code defaultCron} chỉ dùng khi chưa có dòng lịch nào (lần khởi động đầu tiên) và để khôi phục.
 *
 * @param name            mã job ổn định, cũng là giá trị job_name trong job_run và job_schedule
 * @param displayName     tên hiển thị tiếng Việt
 * @param serviceName     service sở hữu job (ví dụ finance-service)
 * @param defaultCron     lịch mặc định, 6 trường Spring (giây phút giờ ngày tháng thứ)
 * @param defaultTimeZone múi giờ mặc định (IANA)
 * @param lockName        tên khóa ShedLock của job, null nếu job không dùng khóa
 * @param manualRunnable  có cho phép "Chạy ngay" không
 * @param recordIdle      true: ghi mọi lần chạy (kể cả SKIPPED); false: chỉ ghi lần có bản ghi xử lý hoặc lỗi
 * @param runner          logic của job; trả về kết quả để ghi lịch sử
 */
public record JobSpec(String name, String displayName, String serviceName, String defaultCron,
        String defaultTimeZone, String lockName, boolean manualRunnable, boolean recordIdle,
        Supplier<JobOutcome> runner) {
}
