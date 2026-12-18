package vn.xnk.platform.report;

import io.minio.GetPresignedObjectUrlArgs;
import io.minio.MinioClient;
import io.minio.http.Method;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.task.TaskExecutor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Yêu cầu và tải báo cáo nền (FR-028, FR-034). Mỗi người dùng có tối đa {@code xnk.report.max-concurrent-per-user}
 * job đang {@code QUEUED} hoặc {@code RUNNING}; vượt thì 429. Link tải ký trước chỉ cấp khi job {@code DONE}.
 */
@Service
public class ReportJobService {

    public static final int DOWNLOAD_TTL_SECONDS = 60;

    public record DownloadUrl(String url, Instant expiresAt) {
    }

    private final ReportJobRepository jobs;
    private final ReportExportJob exportJob;
    private final MinioClient minio;
    private final JdbcTemplate jdbc;
    private final TaskExecutor executor;
    private final String bucket;
    private final int maxConcurrentPerUser;

    public ReportJobService(ReportJobRepository jobs, ReportExportJob exportJob, MinioClient minio, JdbcTemplate jdbc,
            @Qualifier("platformTaskExecutor") TaskExecutor executor,
            @Value("${xnk.storage.minio.bucket-reports}") String bucket,
            @Value("${xnk.report.max-concurrent-per-user:2}") int maxConcurrentPerUser) {
        this.jobs = jobs;
        this.exportJob = exportJob;
        this.minio = minio;
        this.jdbc = jdbc;
        this.executor = executor;
        this.bucket = bucket;
        this.maxConcurrentPerUser = maxConcurrentPerUser;
    }

    @Transactional
    public ReportJob create(AccessContext ctx, String type, Map<String, Object> params) {
        if (type == null || !ReportExportJob.supports(type)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Loại báo cáo chưa được hỗ trợ: " + type);
        }
        // Khóa tư vấn theo người dùng cho đến khi commit: hai yêu cầu đồng thời không cùng vượt giới hạn.
        jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtext(?))::text", String.class,
                "report-jobs:" + ctx.userId());
        long active = jobs.countByRequestedByAndStatusIn(ctx.userId(),
                List.of(ReportJob.Status.QUEUED, ReportJob.Status.RUNNING));
        if (active >= maxConcurrentPerUser) {
            throw new ApiException(ErrorCode.RATE_LIMITED,
                    "Đã đạt giới hạn " + maxConcurrentPerUser + " báo cáo đang chạy");
        }
        Map<String, Object> safeParams = params == null ? Map.of() : Map.copyOf(params);
        ReportJob job = jobs.save(new ReportJob(Ids.newUuidV7(), ctx.userId(), type, safeParams, Instant.now()));
        UUID id = job.getId();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                executor.execute(() -> exportJob.run(id, ctx, type, safeParams));
            }
        });
        return job;
    }

    @Transactional(readOnly = true)
    public ReportJob get(UUID requestedBy, UUID id) {
        return jobs.findByIdAndRequestedBy(id, requestedBy)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy báo cáo"));
    }

    @Transactional(readOnly = true)
    public List<ReportJob> list(UUID requestedBy, int page, int size) {
        return jobs.findByRequestedByOrderByCreatedAtDescIdDesc(requestedBy,
                org.springframework.data.domain.PageRequest.of(page, size));
    }

    @Transactional(readOnly = true)
    public DownloadUrl downloadUrl(UUID requestedBy, UUID id) {
        ReportJob job = get(requestedBy, id);
        if (job.getStatus() != ReportJob.Status.DONE) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Báo cáo chưa sẵn sàng để tải (trạng thái " + job.getStatus() + ")");
        }
        try {
            String url = minio.getPresignedObjectUrl(GetPresignedObjectUrlArgs.builder()
                    .method(Method.GET).bucket(bucket).object(job.getObjectKey())
                    .expiry(DOWNLOAD_TTL_SECONDS).build());
            return new DownloadUrl(url, Instant.now().plusSeconds(DOWNLOAD_TTL_SECONDS));
        } catch (Exception ex) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Không tạo được liên kết tải báo cáo");
        }
    }
}
