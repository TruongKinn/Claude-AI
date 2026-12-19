package vn.xnk.common.jobs;

import static vn.xnk.common.jobs.JobTrigger.MANUAL;
import static vn.xnk.common.jobs.JobTrigger.SCHEDULED;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.outbox.OutboxWriter;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Thực thi job và ghi lịch sử. Job theo lịch gọi {@link #runScheduled(String)} (qua {@link DynamicJobScheduler});
 * "Chạy ngay" gọi {@link #runManually(String, String)}. Logic bên trong job không đổi.
 *
 * <p>Khi một lần chạy kết thúc FAILED, {@link #onRunFailed(String, UUID)} kiểm tra số lần thất bại liên tiếp; đúng
 * lúc chạm ngưỡng (và mỗi lần thất bại tiếp theo khi vẫn trên ngưỡng) thì ghi sự kiện {@code job.failed} vào outbox.
 * Job không gửi Kafka trực tiếp.
 */
@Service
public class JobRunService {

    private static final Logger log = LoggerFactory.getLogger(JobRunService.class);
    /** Giới hạn đếm thất bại liên tiếp khi hiển thị; đủ lớn cho mọi ngưỡng thực tế. */
    static final int STREAK_CAP = 100;
    static final String EVENT_TYPE = "job.failed";
    static final String AGGREGATE_TYPE = "JobRun";

    private final JobSpecRegistry registry;
    private final JobRunStore store;
    private final JobProperties properties;
    private final OutboxWriter outbox;
    private final ObjectMapper json;
    private final TransactionTemplate tx;

    public JobRunService(JobSpecRegistry registry, JobRunStore store, JobProperties properties, OutboxWriter outbox,
            ObjectMapper json, TransactionTemplate tx) {
        this.registry = registry;
        this.store = store;
        this.properties = properties;
        this.outbox = outbox;
        this.json = json;
        this.tx = tx;
    }

    /** Lần chạy theo lịch. Không kiểm tra trùng (lịch đã tuần tự trong một instance). Lỗi được ghi rồi ném lại. */
    public JobOutcome runScheduled(String name) {
        JobSpec spec = registry.require(name);
        Instant started = Instant.now();
        if (spec.recordIdle()) {
            UUID id = store.start(name, SCHEDULED, null, started);
            JobOutcome outcome;
            try {
                outcome = spec.runner().get();
            } catch (RuntimeException ex) {
                finish(spec, id, JobOutcome.failed(ex), Instant.now());
                throw ex;
            }
            finish(spec, id, outcome, Instant.now());
            return outcome;
        }
        JobOutcome outcome;
        try {
            outcome = spec.runner().get();
        } catch (RuntimeException ex) {
            recordCompleted(spec, started, JobOutcome.failed(ex));
            throw ex;
        }
        if (outcome.hasWork()) {
            recordCompleted(spec, started, outcome);
        }
        return outcome;
    }

    /** "Chạy ngay" từ quản trị. Trả về dòng lịch sử vừa ghi; 409 nếu job đang chạy hoặc bị bỏ qua vì khóa. */
    public JobRunView runManually(String name, String actor) {
        JobSpec spec = registry.require(name);
        if (!spec.manualRunnable()) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Job " + name + " không cho chạy thủ công");
        }
        if (isRunning(spec)) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Job " + name + " đang chạy, thử lại sau");
        }
        UUID id = store.start(name, MANUAL, actor, Instant.now());
        JobOutcome outcome;
        try {
            outcome = spec.runner().get();
        } catch (RuntimeException ex) {
            finish(spec, id, JobOutcome.failed(ex), Instant.now());
            throw ex;
        }
        finish(spec, id, outcome, Instant.now());
        JobRunView view = store.find(id).orElseThrow();
        if (outcome.status() == JobRunStatus.SKIPPED) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Job " + name + " đang có lần chạy khác");
        }
        return view;
    }

    /**
     * Xét chuỗi thất bại sau một run FAILED (run vừa xong hoặc run bị giám sát đánh dấu). Ghi job.failed vào outbox
     * khi số lần thất bại liên tiếp đạt hoặc vượt ngưỡng. Không có topic cấu hình thì chỉ ghi cảnh báo trong log.
     */
    public void onRunFailed(String jobName, UUID runId) {
        JobSpec spec = registry.require(jobName);
        int streak = store.consecutiveFailures(jobName, STREAK_CAP);
        int threshold = properties.failureAlertThreshold();
        if (streak < threshold) {
            return;
        }
        log.warn("Job {} thất bại {} lần liên tiếp (ngưỡng {}): {}", jobName, streak, threshold,
                store.find(runId).map(JobRunView::errorMessage).orElse(null));
        String topic = properties.eventTopic();
        if (topic == null || topic.isBlank()) {
            log.warn("Chưa cấu hình xnk.jobs.event-topic, không phát sự kiện job.failed cho {}", jobName);
            return;
        }
        JobRunView run = store.find(runId).orElseThrow();
        Map<String, Object> payload = Map.of(
                "jobName", jobName,
                "service", spec.serviceName(),
                "consecutiveFailures", streak,
                "threshold", threshold,
                "lastRunId", runId.toString(),
                "failedAt", run.finishedAt() == null ? Instant.now().toString() : run.finishedAt().toString(),
                "errorMessage", run.errorMessage() == null ? "" : run.errorMessage());
        EventEnvelope envelope = new EventEnvelope(Ids.newUuidV7(), EVENT_TYPE, 1, Instant.now(), AGGREGATE_TYPE,
                runId, MDC.get("traceId"), EventEnvelope.Actor.system(jobName), json.valueToTree(payload));
        tx.executeWithoutResult(status -> outbox.write(topic, envelope));
    }

    private void finish(JobSpec spec, UUID id, JobOutcome outcome, Instant finishedAt) {
        store.finish(id, outcome, finishedAt);
        if (outcome.status() == JobRunStatus.FAILED) {
            onRunFailed(spec.name(), id);
        }
    }

    private void recordCompleted(JobSpec spec, Instant started, JobOutcome outcome) {
        UUID id = store.insertCompleted(spec.name(), SCHEDULED, null, started, Instant.now(), outcome);
        if (outcome.status() == JobRunStatus.FAILED) {
            onRunFailed(spec.name(), id);
        }
    }

    /**
     * Job đang chạy nếu khóa ShedLock còn hiệu lực (instance khác) hoặc có dòng RUNNING chưa quá
     * {@code xnk.jobs.max-run-duration} (quá thì giám sát đã đánh dấu FAILED).
     */
    public boolean isRunning(JobSpec spec) {
        return (spec.lockName() != null && store.lockHeld(spec.lockName()))
                || store.activeRunExists(spec.name(), Instant.now().minus(properties.maxRunDuration()));
    }
}
