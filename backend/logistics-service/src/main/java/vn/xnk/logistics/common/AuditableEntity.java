package vn.xnk.logistics.common;

import jakarta.persistence.Column;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

/**
 * Cột chung của bảng nghiệp vụ logistics (data-model.md mục 0). {@code createdBy} và {@code updatedBy} là
 * {@code userId} của AccessContext (kiểu uuid theo logistics-service.yaml). {@code version} là khóa lạc quan và
 * được trả ra ngoài dưới dạng ETag.
 */
@MappedSuperclass
public abstract class AuditableEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by", nullable = false)
    private UUID updatedBy;

    @Version
    @Column(name = "version", nullable = false)
    private long version;

    protected AuditableEntity() {
    }

    protected AuditableEntity(UUID id, UUID actorId) {
        this.id = id;
        this.createdBy = actorId;
        this.createdAt = Instant.now();
        this.updatedAt = this.createdAt;
        this.updatedBy = actorId;
    }

    /** Ghi nhận người sửa và thời điểm sửa; khóa lạc quan tăng khi flush. */
    public void touch(UUID actorId) {
        this.updatedAt = Instant.now();
        this.updatedBy = actorId;
    }

    public UUID getId() {
        return id;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public UUID getUpdatedBy() {
        return updatedBy;
    }

    public long getVersion() {
        return version;
    }
}
