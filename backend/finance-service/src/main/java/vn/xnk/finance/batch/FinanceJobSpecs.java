package vn.xnk.finance.batch;

import java.time.Clock;
import java.time.LocalDate;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import vn.xnk.common.batch.BatchSupport.BatchReport;
import vn.xnk.common.batch.BatchSupport.RecordError;
import vn.xnk.common.jobs.JobOutcome;
import vn.xnk.common.jobs.JobSpec;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.batch.ArApRevaluationJob.RevaluationRun;
import vn.xnk.finance.reminder.DebtDueReminderJob;
import vn.xnk.finance.reminder.DebtDueReminderJob.ReminderRun;

/**
 * Khai báo các job của finance-service cho lịch có thể sửa và màn hình cấu hình job. Logic nằm ở ExchangeRateSyncJob,
 * ArApRevaluationJob và DebtDueReminderJob, không đổi ở đây: spec chỉ gọi chúng, đặt lịch mặc định và đổi kết quả thành
 * {@link JobOutcome} để ghi lịch sử. Lịch thực tế đọc từ job_schedule (xem JobScheduleService).
 */
@Configuration(proxyBeanMethods = false)
public class FinanceJobSpecs {

    public static final String RATE_SYNC = "exchange-rate-sync";
    public static final String SERVICE = "finance-service";
    static final String DEFAULT_TIME_ZONE = "Asia/Ho_Chi_Minh";
    static final String RATE_SYNC_CRON = "0 0 9 * * *";
    static final String REVALUATION_CRON = "0 0 1 * * *";
    static final String DEBT_REMINDER_CRON = "0 0 7 * * *";
    static final int MAX_ERRORS_IN_MESSAGE = 3;

    @Bean
    JobSpec exchangeRateSyncSpec(ExchangeRateSyncJob rateSync, Clock financeClock) {
        // run() trả void và không báo số bản ghi, nên processed để trống (hiển thị "—").
        return new JobSpec(RATE_SYNC, "Đồng bộ tỷ giá", SERVICE, RATE_SYNC_CRON, DEFAULT_TIME_ZONE, null,
                true, true, () -> {
                    rateSync.run(LocalDate.now(financeClock));
                    return JobOutcome.completed(null, null, null);
                });
    }

    @Bean
    JobSpec revaluationSpec(ArApRevaluationJob revaluation, Clock financeClock) {
        return new JobSpec(ArApRevaluationJob.JOB, "Đánh giá lại công nợ AR/AP", SERVICE, REVALUATION_CRON,
                DEFAULT_TIME_ZONE, ArApRevaluationJob.JOB, true, true, () -> {
                    RevaluationRun run = revaluation.run(LocalDate.now(financeClock));
                    if (!run.ran()) {
                        return JobOutcome.skipped("Một instance khác đang giữ khóa đánh giá lại");
                    }
                    BatchReport report = run.report();
                    return JobOutcome.completed(report.processed(), report.failed(), errorsOf(report));
                });
    }

    /** Số đã xử lý là số nhắc nợ vừa phát, không phải số khoản được xét. */
    @Bean
    JobSpec debtDueReminderSpec(DebtDueReminderJob reminder, Clock financeClock) {
        return new JobSpec(DebtDueReminderJob.JOB, "Nhắc công nợ đến hạn", SERVICE, DEBT_REMINDER_CRON,
                DEFAULT_TIME_ZONE, DebtDueReminderJob.JOB, true, true, () -> {
                    ReminderRun run = reminder.run(BusinessDates.today(financeClock));
                    if (!run.ran()) {
                        return JobOutcome.skipped("Một instance khác đang giữ khóa nhắc nợ");
                    }
                    return JobOutcome.completed(run.sent(), run.report().failed(), errorsOf(run.report()));
                });
    }

    private static String errorsOf(BatchReport report) {
        return report.errors().stream().limit(MAX_ERRORS_IN_MESSAGE)
                .map(RecordError::message).reduce((a, b) -> a + "; " + b).orElse(null);
    }
}
