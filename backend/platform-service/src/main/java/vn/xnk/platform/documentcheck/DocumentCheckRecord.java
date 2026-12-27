package vn.xnk.platform.documentcheck;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import vn.xnk.platform.documentcheck.CheckTypes.Kind;
import vn.xnk.platform.documentcheck.CheckTypes.Result;

/** Một lần đối chiếu đã lưu, chỉ thêm. {@code payloadEnc} là JSON đã mã hóa: dữ liệu trích và các phát hiện. */
@Entity
@Table(name = "document_check", schema = "platform")
public class DocumentCheckRecord {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "document_id", nullable = false, updatable = false)
    private UUID documentId;

    @Column(name = "document_version", nullable = false, updatable = false)
    private int documentVersion;

    @Enumerated(EnumType.STRING)
    @Column(name = "document_type", nullable = false, length = 32, updatable = false)
    private Kind documentType;

    @Column(name = "order_id", nullable = false, updatable = false)
    private UUID orderId;

    @Enumerated(EnumType.STRING)
    @Column(name = "result", nullable = false, length = 16, updatable = false)
    private Result result;

    @Column(name = "provider", nullable = false, length = 32, updatable = false)
    private String provider;

    @Column(name = "model", nullable = false, length = 128, updatable = false)
    private String model;

    @Column(name = "payload_enc", nullable = false, updatable = false)
    private String payloadEnc;

    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected DocumentCheckRecord() {
        // Dành cho JPA.
    }

    public DocumentCheckRecord(UUID id, UUID documentId, int documentVersion, Kind documentType, UUID orderId,
            Result result, String provider, String model, String payloadEnc, UUID createdBy, Instant createdAt) {
        this.id = id;
        this.documentId = documentId;
        this.documentVersion = documentVersion;
        this.documentType = documentType;
        this.orderId = orderId;
        this.result = result;
        this.provider = provider;
        this.model = model;
        this.payloadEnc = payloadEnc;
        this.createdBy = createdBy;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public UUID getDocumentId() {
        return documentId;
    }

    public int getDocumentVersion() {
        return documentVersion;
    }

    public UUID getOrderId() {
        return orderId;
    }

    public Result getResult() {
        return result;
    }

    public String getProvider() {
        return provider;
    }

    public String getModel() {
        return model;
    }

    public String getPayloadEnc() {
        return payloadEnc;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
