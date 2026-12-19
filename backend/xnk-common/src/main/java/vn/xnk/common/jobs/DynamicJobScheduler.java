package vn.xnk.common.jobs;

import java.util.Map;
import java.util.Optional;
import java.util.TimeZone;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.scheduling.support.CronTrigger;
import org.springframework.stereotype.Component;

/**
 * Đặt và đăng ký lại lịch của job lúc chạy (không cần khởi động lại service). Mỗi job có tối đa một đăng ký; đăng ký
 * lại hủy đăng ký cũ. Một job không chạy chồng lên chính nó trong cùng instance: lần kích hoạt đến khi lần trước còn
 * chạy thì bỏ qua (khóa ShedLock của job vẫn chặn trùng giữa các instance).
 */
@Component
public class DynamicJobScheduler implements DisposableBean {

    private static final Logger log = LoggerFactory.getLogger(DynamicJobScheduler.class);

    /** Lịch đang đăng ký của một job. */
    public record Registration(String cron, String timeZone) {
    }

    private record Entry(Registration registration, ScheduledFuture<?> future, AtomicBoolean running) {
    }

    private final JobRunService jobRuns;
    private final ThreadPoolTaskScheduler pool;
    private final Map<String, Entry> entries = new ConcurrentHashMap<>();

    public DynamicJobScheduler(JobRunService jobRuns) {
        this.jobRuns = jobRuns;
        this.pool = new ThreadPoolTaskScheduler();
        pool.setPoolSize(4);
        pool.setThreadNamePrefix("xnk-job-");
        pool.setRemoveOnCancelPolicy(true);
        pool.initialize();
    }

    /**
     * Đăng ký lại job theo lịch mới. {@code enabled = false} chỉ hủy đăng ký. Lịch phải đã được kiểm tra hợp lệ
     * (JobScheduleService làm việc đó); cron sai ở đây sẽ ném IllegalArgumentException.
     */
    public synchronized void reschedule(String name, String cron, String timeZone, boolean enabled) {
        Entry old = entries.remove(name);
        AtomicBoolean running = old == null ? new AtomicBoolean(false) : old.running();
        if (old != null) {
            old.future().cancel(false);
        }
        if (!enabled) {
            log.info("Job {} tắt lịch", name);
            return;
        }
        CronTrigger trigger = new CronTrigger(cron, TimeZone.getTimeZone(timeZone));
        ScheduledFuture<?> future = pool.schedule(() -> fire(name, running), trigger);
        entries.put(name, new Entry(new Registration(cron, timeZone), future, running));
        log.info("Job {} đặt lịch {} ({})", name, cron, timeZone);
    }

    /** Lịch đang đăng ký của job, empty nếu job tắt hoặc chưa đăng ký. */
    public Optional<Registration> registration(String name) {
        return Optional.ofNullable(entries.get(name)).map(Entry::registration);
    }

    void fire(String name, AtomicBoolean running) {
        if (!running.compareAndSet(false, true)) {
            log.info("Job {} còn đang chạy từ lần trước, bỏ qua lần kích hoạt này", name);
            return;
        }
        try {
            jobRuns.runScheduled(name);
        } catch (RuntimeException ex) {
            // Lỗi đã được ghi vào job_run và job.failed đã xét ở JobRunService; chỉ ghi log ở đây.
            log.warn("Job {} lỗi trong lần chạy theo lịch: {}", name, ex.getMessage());
        } finally {
            running.set(false);
        }
    }

    @Override
    public void destroy() {
        pool.shutdown();
    }
}
