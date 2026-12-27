package vn.xnk.trade.jobs;

import java.time.Clock;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import vn.xnk.common.batch.BatchSupport;
import vn.xnk.common.jobs.JobOutcome;
import vn.xnk.common.jobs.JobSpec;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.trade.lc.LcDeadlineReminderJob;

/** Khai báo job định kỳ của trade-service cho lịch có thể sửa và màn hình cấu hình job. */
@Configuration(proxyBeanMethods = false)
public class TradeJobSpecs {

    public static final String SERVICE = "trade-service";
    static final String REMINDER_CRON = "0 30 7 * * *";
    static final Duration REMINDER_LOCK_AT_MOST = Duration.ofMinutes(30);

    /** Nhắc hạn L/C: mỗi sáng 07:30 giờ Việt Nam. Không gửi trùng một mốc (bảng lc_reminder_log). */
    @Bean
    JobSpec lcDeadlineReminderSpec(LcDeadlineReminderJob reminder, BatchSupport batch, Clock tradeClock) {
        return new JobSpec(LcDeadlineReminderJob.JOB, "Nhắc hạn L/C", SERVICE, REMINDER_CRON,
                BusinessDates.ZONE.getId(), LcDeadlineReminderJob.LOCK, true, true, () -> {
                    AtomicReference<JobOutcome> outcome = new AtomicReference<>();
                    boolean ran = batch.runExclusively(LcDeadlineReminderJob.LOCK, REMINDER_LOCK_AT_MOST, () ->
                            outcome.set(reminder.run(BusinessDates.today(tradeClock))));
                    return ran ? outcome.get() : JobOutcome.skipped("Một instance khác đang nhắc hạn L/C");
                });
    }
}
