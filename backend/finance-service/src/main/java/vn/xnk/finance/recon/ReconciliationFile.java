package vn.xnk.finance.recon;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Tệp đối soát đã nhận (data-model.md reconciliation_file). Chỉ lưu sha256 và số dòng; nội dung tệp không lưu (không có
 * MinIO trong phạm vi này), nên object_key để trống.
 */
@Entity
@Table(name = "reconciliation_file")
public class ReconciliationFile {

    public static final String QUEUED = "QUEUED";
    public static final String RUNNING = "RUNNING";
    public static final String DONE = "DONE";
    public static final String FAILED = "FAILED";

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "file_name", nullable = false, length = 255)
    private String fileName;

    @Column(name = "sha256", nullable = false, length = 64)
    private String sha256;

    @Column(name = "total_rows", nullable = false)
    private int totalRows;

    @Column(name = "matched_rows", nullable = false)
    private int matchedRows;

    @Column(name = "status", nullable = false, length = 10)
    private String status;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Column(name = "partner_id")
    private UUID partnerId;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", length = 3)
    private String currency;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @Version
    @Column(name = "version", nullable = false)
    private long version;

    protected ReconciliationFile() {
    }

    public ReconciliationFile(UUID id, String fileName, String sha256, int totalRows, UUID branchId, UUID createdBy) {
        this.id = id;
        this.fileName = fileName;
        this.sha256 = sha256;
        this.totalRows = totalRows;
        this.status = QUEUED;
        this.branchId = branchId;
        this.createdAt = Instant.now();
        this.createdBy = createdBy;
    }

    public void markMatched(int matched) {
        this.matchedRows = matched;
    }

    public void setStatus(String newStatus) {
        this.status = newStatus;
    }

    public UUID getId() {
        return id;
    }

    public String getFileName() {
        return fileName;
    }

    public String getSha256() {
        return sha256;
    }

    public int getTotalRows() {
        return totalRows;
    }

    public int getMatchedRows() {
        return matchedRows;
    }

    public String getStatus() {
        return status;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public String getCurrency() {
        return currency;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setScope(UUID newPartnerId, String newCurrency) {
        this.partnerId = newPartnerId;
        this.currency = newCurrency;
    }
}
