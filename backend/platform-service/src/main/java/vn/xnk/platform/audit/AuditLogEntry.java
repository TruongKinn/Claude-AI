package vn.xnk.platform.audit;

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
import vn.xnk.common.audit.AuditPublisher;

/** Một dòng {@code platform.audit_log}: chỉ thêm, không sửa, không xóa (data-model.md mục 5, R11, R18). */
@Entity
@Table(name = "audit_log")
public class AuditLogEntry {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 16)
    private AuditPublisher.Kind kind;

    @Column(name = "actor_id")
    private UUID actorId;

    @Column(name = "actor_name", length = 255)
    private String actorName;

    @Column(name = "branch_id")
    private UUID branchId;

    @Column(name = "partner_id")
    private UUID partnerId;

    @Column(name = "action", nullable = false, length = 64)
    private String action;

    @Column(name = "entity_type", nullable = false, length = 64)
    private String entityType;

    @Column(name = "entity_id", nullable = false, length = 128)
    private String entityId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "before", columnDefinition = "jsonb")
    private Map<String, Object> before;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "after", columnDefinition = "jsonb")
    private Map<String, Object> after;

    @Column(name = "trace_id", length = 64)
    private String traceId;

    @Column(name = "source_event_id", nullable = false, updatable = false)
    private UUID sourceEventId;

    protected AuditLogEntry() {
        // Dành cho JPA.
    }

    public AuditLogEntry(UUID id, Instant occurredAt, AuditPublisher.Kind kind, UUID actorId, String actorName,
            UUID branchId, UUID partnerId, String action, String entityType, String entityId,
            Map<String, Object> before, Map<String, Object> after, String traceId, UUID sourceEventId) {
        this.id = id;
        this.occurredAt = occurredAt;
        this.kind = kind;
        this.actorId = actorId;
        this.actorName = actorName;
        this.branchId = branchId;
        this.partnerId = partnerId;
        this.action = action;
        this.entityType = entityType;
        this.entityId = entityId;
        this.before = before;
        this.after = after;
        this.traceId = traceId;
        this.sourceEventId = sourceEventId;
    }

    public UUID getId() {
        return id;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    public AuditPublisher.Kind getKind() {
        return kind;
    }

    public UUID getActorId() {
        return actorId;
    }

    public String getActorName() {
        return actorName;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public String getAction() {
        return action;
    }

    public String getEntityType() {
        return entityType;
    }

    public String getEntityId() {
        return entityId;
    }

    public Map<String, Object> getBefore() {
        return before;
    }

    public Map<String, Object> getAfter() {
        return after;
    }

    public String getTraceId() {
        return traceId;
    }

    public UUID getSourceEventId() {
        return sourceEventId;
    }
}
