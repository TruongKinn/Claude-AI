package vn.xnk.logistics.scan;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Quét định kỳ các tệp PENDING. Một instance tại một thời điểm nhờ ShedLock (R21). Tắt bằng xnk.malware-scan.scheduler-enabled=false. */
@Component
@ConditionalOnProperty(prefix = "xnk.malware-scan", name = "scheduler-enabled", havingValue = "true",
        matchIfMissing = true)
public class ScanScheduler {

    private final ScanService scanService;

    public ScanScheduler(ScanService scanService) {
        this.scanService = scanService;
    }

    @Scheduled(fixedDelayString = "${xnk.malware-scan.poll-interval:PT5S}")
    @SchedulerLock(name = "logistics-scan-pending", lockAtMostFor = "PT5M")
    public void run() {
        scanService.scanPending();
    }
}
