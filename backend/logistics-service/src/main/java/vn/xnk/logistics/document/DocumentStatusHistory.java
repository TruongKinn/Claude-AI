package vn.xnk.logistics.document;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Một dòng lịch sử trạng thái chứng từ. Chỉ thêm, không có setter (FR-013; trigger chặn sửa và xóa). */
@Entity
@Table(name = "document_status_history")
public class DocumentStatusHistory {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "document_id", nullable = false, updatable = false)
    private UUID documentId;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 12, updatable = false)
    private DocumentStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false, length = 12, updatable = false)
    private DocumentStatus toStatus;

    @Column(name = "actor_id", nullable = false, updatable = false)
    private UUID actorId;

    @Column(name = "reason", length = 1000, updatable = false)
    private String reason;

    @Column(name = "at", nullable = false, updatable = false)
    private Instant at;

    protected DocumentStatusHistory() {
    }

    public DocumentStatusHistory(UUID id, UUID documentId, DocumentStatus fromStatus, DocumentStatus toStatus,
            UUID actorId, String reason, Instant at) {
        this.id = id;
        this.documentId = documentId;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.actorId = actorId;
        this.reason = reason;
        this.at = at;
    }

    public UUID getId() {
        return id;
    }

    public UUID getDocumentId() {
        return documentId;
    }

    public DocumentStatus getFromStatus() {
        return fromStatus;
    }

    public DocumentStatus getToStatus() {
        return toStatus;
    }

    public UUID getActorId() {
        return actorId;
    }

    public String getReason() {
        return reason;
    }

    public Instant getAt() {
        return at;
    }
}
