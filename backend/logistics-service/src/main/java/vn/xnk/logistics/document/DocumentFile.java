package vn.xnk.logistics.document;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import vn.xnk.logistics.scan.ScanStatus;

/**
 * Tệp đính kèm của chứng từ. {@code objectKey} trỏ tới MinIO: khu vực tạm {@code pending/}, sau khi quét thành
 * {@code documents/...} (CLEAN) hoặc {@code quarantine/...} (INFECTED). {@code sha256} phát hiện thay đổi (FR-015).
 * Không có khóa lạc quan: tệp chỉ được thêm và đổi trạng thái quét.
 */
@Entity
@Table(name = "document_file")
public class DocumentFile {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "document_id", nullable = false, updatable = false)
    private UUID documentId;

    @Column(name = "version", nullable = false, updatable = false)
    private int version;

    @Column(name = "file_name", nullable = false, length = 255)
    private String fileName;

    @Column(name = "object_key", nullable = false, unique = true, length = 500)
    private String objectKey;

    @Column(name = "sha256", nullable = false, length = 64)
    private String sha256;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(name = "content_type", nullable = false, length = 100)
    private String contentType;

    @Enumerated(EnumType.STRING)
    @Column(name = "scan_status", nullable = false, length = 10)
    private ScanStatus scanStatus;

    @Column(name = "uploaded_by", nullable = false, updatable = false)
    private UUID uploadedBy;

    @Column(name = "uploaded_at", nullable = false, updatable = false)
    private Instant uploadedAt;

    protected DocumentFile() {
    }

    public DocumentFile(UUID id, UUID documentId, int version, String fileName, String objectKey, String sha256,
            long sizeBytes, String contentType, UUID uploadedBy, Instant uploadedAt) {
        this.id = id;
        this.documentId = documentId;
        this.version = version;
        this.fileName = fileName;
        this.objectKey = objectKey;
        this.sha256 = sha256;
        this.sizeBytes = sizeBytes;
        this.contentType = contentType;
        this.scanStatus = ScanStatus.PENDING;
        this.uploadedBy = uploadedBy;
        this.uploadedAt = uploadedAt;
    }

    /** Quét sạch: chuyển khỏi khu vực tạm sang khóa cuối. */
    public void markClean(String finalKey) {
        this.scanStatus = ScanStatus.CLEAN;
        this.objectKey = finalKey;
    }

    /** Nhiễm: tệp đã được cách ly ở khóa mới. */
    public void markInfected(String quarantineKey) {
        this.scanStatus = ScanStatus.INFECTED;
        this.objectKey = quarantineKey;
    }

    public UUID getId() {
        return id;
    }

    public UUID getDocumentId() {
        return documentId;
    }

    public int getVersion() {
        return version;
    }

    public String getFileName() {
        return fileName;
    }

    public String getObjectKey() {
        return objectKey;
    }

    public String getSha256() {
        return sha256;
    }

    public long getSizeBytes() {
        return sizeBytes;
    }

    public String getContentType() {
        return contentType;
    }

    public ScanStatus getScanStatus() {
        return scanStatus;
    }

    public UUID getUploadedBy() {
        return uploadedBy;
    }

    public Instant getUploadedAt() {
        return uploadedAt;
    }
}
