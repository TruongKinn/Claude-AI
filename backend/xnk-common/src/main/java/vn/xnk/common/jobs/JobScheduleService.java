package vn.xnk.common.jobs;

import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;

/**
 * Lịch của job: nạp từ job_schedule khi khởi động (tạo dòng mặc định từ {@link JobSpec} nếu chưa có), sửa qua
 * {@link #update}, ghi mọi thay đổi vào job_schedule_history và đăng ký lại ngay trong cùng instance.
 */
@Service
public class JobScheduleService {

    private static final Logger log = LoggerFactory.getLogger(JobScheduleService.class);
    /** Chu kỳ tối thiểu cho phép. Đủ cho job quét mã độc (mỗi 5 giây), chặn lịch dày hơn. */
    static final Duration MIN_INTERVAL = Duration.ofSeconds(5);
    static final int MAX_PAGE_SIZE = 100;

    private final JobSpecRegistry registry;
    private final JobScheduleStore store;
    private final DynamicJobScheduler scheduler;
    private final JobProperties properties;
    private final TransactionTemplate tx;

    public JobScheduleService(JobSpecRegistry registry, JobScheduleStore store, DynamicJobScheduler scheduler,
            JobProperties properties, TransactionTemplate tx) {
        this.registry = registry;
        this.store = store;
        this.scheduler = scheduler;
        this.properties = properties;
        this.tx = tx;
    }

    /** Khi ứng dụng sẵn sàng: tạo lịch mặc định còn thiếu rồi đặt lịch mọi job theo dòng trong DB. */
    @EventListener(ApplicationReadyEvent.class)
    public void startSchedules() {
        Instant now = Instant.now();
        registry.all().forEach(spec ->
                store.insertDefaultIfAbsent(spec.name(), spec.defaultCron(), spec.defaultTimeZone(), now));
        if (!properties.schedulerEnabled()) {
            log.info("Lịch job đang tắt (xnk.jobs.scheduler-enabled=false)");
            return;
        }
        for (JobSpec spec : registry.all()) {
            JobScheduleView current = store.find(spec.name()).orElseThrow();
            scheduler.reschedule(spec.name(), current.cron(), current.timeZone(), current.enabled());
        }
    }

    /** Lịch hiện hành của job, kèm lịch mặc định và lần chạy kế tiếp. */
    public JobScheduleView view(String name) {
        JobSpec spec = registry.require(name);
        JobScheduleView stored = store.find(name).orElse(null);
        String cron = stored == null ? spec.defaultCron() : stored.cron();
        String timeZone = stored == null ? spec.defaultTimeZone() : stored.timeZone();
        boolean enabled = stored == null || stored.enabled();
        return new JobScheduleView(name, cron, timeZone, enabled, stored == null ? null : stored.updatedBy(),
                stored == null ? null : stored.updatedAt(), spec.defaultCron(), spec.defaultTimeZone(),
                nextRunAt(cron, timeZone, enabled));
    }

    /**
     * Đổi lịch của job. Lịch không đổi thì không ghi lịch sử. Sau khi ghi DB, job được đăng ký lại ngay.
     *
     * @throws ApiException VALIDATION_ERROR (422) nếu cron, múi giờ không hợp lệ hoặc chu kỳ quá ngắn
     */
    public JobScheduleView update(String name, String cron, String timeZone, boolean enabled, String reason,
            String actor) {
        registry.require(name);
        validate(cron, timeZone);
        String note = reason == null || reason.isBlank() ? null : reason.trim();
        Instant now = Instant.now();
        tx.executeWithoutResult(status -> {
            JobScheduleView current = store.findForUpdate(name).orElseGet(() -> {
                JobSpec spec = registry.require(name);
                store.insertDefaultIfAbsent(name, spec.defaultCron(), spec.defaultTimeZone(), now);
                return store.findForUpdate(name).orElseThrow();
            });
            if (current.cron().equals(cron) && current.timeZone().equals(timeZone)
                    && current.enabled() == enabled) {
                return;
            }
            store.update(name, cron, timeZone, enabled, actor, now);
            store.insertChange(new JobScheduleChange(null, name, current.cron(), cron, current.timeZone(), timeZone,
                    current.enabled(), enabled, actor, now, note));
        });
        if (properties.schedulerEnabled()) {
            scheduler.reschedule(name, cron, timeZone, enabled);
        }
        log.info("Job {} đổi lịch thành {} ({}), bật={}, bởi {}", name, cron, timeZone, enabled, actor);
        return view(name);
    }

    public OffsetPage<JobScheduleChange> history(String name, int page, int size) {
        registry.require(name);
        return store.history(name, Math.max(0, page), Math.max(1, Math.min(size, MAX_PAGE_SIZE)));
    }

    /** Kiểm tra cron (6 trường), múi giờ IANA và chu kỳ tối thiểu. Ném ApiException 422 khi sai. */
    static void validate(String cron, String timeZone) {
        if (cron == null || !CronExpression.isValidExpression(cron)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Biểu thức cron không hợp lệ: cần 6 trường giây phút giờ ngày tháng thứ, ví dụ 0 0 9 * * *");
        }
        if (timeZone == null || !ZoneId.getAvailableZoneIds().contains(timeZone)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Múi giờ không hợp lệ: " + timeZone + " (dùng tên IANA, ví dụ Asia/Ho_Chi_Minh)");
        }
        CronExpression expr = CronExpression.parse(cron);
        ZonedDateTime first = expr.next(ZonedDateTime.now(ZoneId.of(timeZone)));
        ZonedDateTime second = first == null ? null : expr.next(first);
        if (second == null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Lịch này không bao giờ chạy");
        }
        if (Duration.between(first, second).compareTo(MIN_INTERVAL) < 0) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Chu kỳ chạy tối thiểu là " + MIN_INTERVAL.toSeconds() + " giây");
        }
    }

    static Instant nextRunAt(String cron, String timeZone, boolean enabled) {
        if (!enabled) {
            return null;
        }
        try {
            ZonedDateTime next = CronExpression.parse(cron).next(ZonedDateTime.now(ZoneId.of(timeZone)));
            return next == null ? null : next.toInstant();
        } catch (DateTimeException | IllegalArgumentException ex) {
            return null;
        }
    }
}
