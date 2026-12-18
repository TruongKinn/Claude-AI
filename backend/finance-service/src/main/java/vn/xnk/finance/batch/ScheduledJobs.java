package vn.xnk.finance.batch;

import java.time.Clock;
import java.time.LocalDate;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Lịch chạy job tài chính (common-jobs). Tắt bằng {@code xnk.finance.jobs.scheduler-enabled=false}. */
@Component
@EnableScheduling
@ConditionalOnProperty(prefix = "xnk.finance.jobs", name = "scheduler-enabled", havingValue = "true",
        matchIfMissing = true)
public class ScheduledJobs {

    private final ArApRevaluationJob revaluation;
    private final ExchangeRateSyncJob rateSync;
    private final Clock clock;

    public ScheduledJobs(ArApRevaluationJob revaluation, ExchangeRateSyncJob rateSync, Clock clock) {
        this.revaluation = revaluation;
        this.rateSync = rateSync;
        this.clock = clock;
    }

    @Scheduled(cron = "0 0 9 * * *", zone = "Asia/Ho_Chi_Minh")
    public void syncExchangeRates() {
        rateSync.run(LocalDate.now(clock));
    }

    @Scheduled(cron = "0 0 1 * * *", zone = "Asia/Ho_Chi_Minh")
    public void revalueNightly() {
        revaluation.run(LocalDate.now(clock));
    }
}
