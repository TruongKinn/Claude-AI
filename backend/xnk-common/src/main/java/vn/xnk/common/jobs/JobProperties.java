package vn.xnk.common.jobs;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Cấu hình chung của job định kỳ (xnk.jobs.*).
 *
 * @param schedulerEnabled   đặt lịch các job khi khởi động; false trong test
 * @param supervisorEnabled  bật giám sát run treo và cảnh báo; false trong test
 * @param maxRunDuration     thời gian tối đa một run được ở trạng thái RUNNING; quá thì giám sát đánh dấu FAILED
 * @param failureAlertThreshold số lần thất bại liên tiếp để cảnh báo và phát job.failed
 * @param eventTopic         topic Kafka (qua outbox) cho sự kiện job.failed của service; null thì không phát
 */
@ConfigurationProperties("xnk.jobs")
public record JobProperties(
        @DefaultValue("true") boolean schedulerEnabled,
        @DefaultValue("true") boolean supervisorEnabled,
        @DefaultValue("PT2H") Duration maxRunDuration,
        @DefaultValue("3") int failureAlertThreshold,
        String eventTopic) {
}
