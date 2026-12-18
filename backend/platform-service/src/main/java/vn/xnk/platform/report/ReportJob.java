package vn.xnk.platform.report;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Một yêu cầu xuất báo cáo chạy nền (data-model.md mục 5, FR-028). */
@Entity
@Table(name = "report_job")
public class ReportJob {

    public enum Status {
        QUEUED, RUNNING, DONE, FAILED
    }

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "requested_by", nullable = false, updatable = false)
    private UUID requestedBy;

    @Column(name = "type", nullable = false, length = 32, updatable = false)
    private String type;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "params", columnDefinition = "jsonb", updatable = false)
    private Map<String, Object> params;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private Status status;

    @Column(name = "object_key", length = 512)
    private String objectKey;

    @Column(name = "error", length = 1000)
    private String error;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    protected ReportJob() {
        // Dành cho JPA.
    }

    public ReportJob(UUID id, UUID requestedBy, String type, Map<String, Object> params, Instant createdAt) {
        this.id = id;
        this.requestedBy = requestedBy;
        this.type = type;
        this.params = params;
        this.createdAt = createdAt;
        this.status = Status.QUEUED;
    }

    public void start() {
        this.status = Status.RUNNING;
    }

    public void complete(String objectKey, Instant at) {
        this.objectKey = objectKey;
        this.status = Status.DONE;
        this.finishedAt = at;
    }

    public void fail(String error, Instant at) {
        this.error = error;
        this.status = Status.FAILED;
        this.finishedAt = at;
    }

    public UUID getId() {
        return id;
    }

    public UUID getRequestedBy() {
        return requestedBy;
    }

    public String getType() {
        return type;
    }

    public Map<String, Object> getParams() {
        return params;
    }

    public Status getStatus() {
        return status;
    }

    public String getObjectKey() {
        return objectKey;
    }

    public String getError() {
        return error;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }
}
