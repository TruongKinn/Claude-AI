package vn.xnk.logistics.scan;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import vn.xnk.common.batch.BatchSupport;
import vn.xnk.common.jobs.JobOutcome;
import vn.xnk.common.jobs.JobSpec;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.logistics.demurrage.ContainerFreeTimeReminderJob;
import vn.xnk.logistics.reminder.ShipmentReminderJob;

/**
 * Khai báo job quét mã độc cho lịch có thể sửa và màn hình cấu hình job. Job chạy mỗi vài giây nên
 * {@code recordIdle = false}: chỉ lần có tệp được xử lý mới vào lịch sử. Khóa ShedLock được giữ quanh logic quét
 * (trước đây nằm trên @Scheduled), nên một instance quét tại một thời điểm; lần không giành được khóa trả SKIPPED
 * và không ghi lịch sử. Không cho "Chạy ngay".
 */
@Configuration(proxyBeanMethods = false)
public class LogisticsJobSpecs {

    public static final String SCAN_JOB = "malware-scan-pending";
    public static final String SCAN_LOCK = "logistics-scan-pending";
    public static final String SERVICE = "logistics-service";
    /** Lịch mặc định: mỗi 5 giây (thay cho fixedDelay PT5S trước đây). */
    static final String SCAN_CRON = "*/5 * * * * *";
    static final String SCAN_TIME_ZONE = "Asia/Ho_Chi_Minh";
    static final Duration SCAN_LOCK_AT_MOST = Duration.ofMinutes(5);
    static final String REMINDER_CRON = "0 0 8 * * *";
    static final String FREE_TIME_CRON = "0 15 8 * * *";
    static final Duration REMINDER_LOCK_AT_MOST = Duration.ofMinutes(30);

    @Bean
    JobSpec malwareScanSpec(ScanService scanService, BatchSupport batch) {
        return new JobSpec(SCAN_JOB, "Quét mã độc chứng từ", SERVICE, SCAN_CRON, SCAN_TIME_ZONE, SCAN_LOCK, false,
                false, () -> {
                    AtomicReference<JobOutcome> outcome = new AtomicReference<>();
                    boolean ran = batch.runExclusively(SCAN_LOCK, SCAN_LOCK_AT_MOST, () ->
                            // scanPending trả số tệp đã xử lý trong lượt; lỗi từng tệp được ghi log và tệp giữ PENDING.
                            outcome.set(JobOutcome.completed(scanService.scanPending(), null, null)));
                    return ran ? outcome.get() : JobOutcome.skipped("Một instance khác đang quét tệp");
                });
    }

    /** Nhắc chứng từ thiếu: mỗi sáng 08:00 giờ Việt Nam. Không gửi trùng trong ngày (bảng shipment_reminder_log). */
    @Bean
    JobSpec shipmentReminderSpec(ShipmentReminderJob reminder, BatchSupport batch) {
        return new JobSpec(ShipmentReminderJob.JOB, "Nhắc chứng từ thiếu cho lô hàng", SERVICE, REMINDER_CRON,
                SCAN_TIME_ZONE, ShipmentReminderJob.LOCK, true, false, () -> {
                    AtomicReference<JobOutcome> outcome = new AtomicReference<>();
                    boolean ran = batch.runExclusively(ShipmentReminderJob.LOCK, REMINDER_LOCK_AT_MOST, () ->
                            outcome.set(reminder.run(LocalDate.now(ZoneId.of(SCAN_TIME_ZONE)))));
                    return ran ? outcome.get() : JobOutcome.skipped("Một instance khác đang nhắc chứng từ");
                });
    }

    /** Nhắc phí lưu container: mỗi sáng 08:15 giờ Việt Nam. Không gửi trùng (container_free_time_reminder_log). */
    @Bean
    JobSpec containerFreeTimeReminderSpec(ContainerFreeTimeReminderJob reminder, BatchSupport batch, Clock clock) {
        return new JobSpec(ContainerFreeTimeReminderJob.JOB, "Nhắc phí lưu container", SERVICE, FREE_TIME_CRON,
                SCAN_TIME_ZONE, ContainerFreeTimeReminderJob.LOCK, true, false, () -> {
                    AtomicReference<JobOutcome> outcome = new AtomicReference<>();
                    boolean ran = batch.runExclusively(ContainerFreeTimeReminderJob.LOCK, REMINDER_LOCK_AT_MOST, () ->
                            outcome.set(reminder.run(BusinessDates.today(clock))));
                    return ran ? outcome.get() : JobOutcome.skipped("Một instance khác đang nhắc phí lưu container");
                });
    }
}
