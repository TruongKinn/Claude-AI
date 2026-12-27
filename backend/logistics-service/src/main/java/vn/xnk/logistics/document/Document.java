package vn.xnk.logistics.document;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;
import vn.xnk.logistics.common.AuditableEntity;

/**
 * Chứng từ. {@code partnerId} và {@code branchId} được sao chép từ đơn hàng khi tạo (data-model.md mục 0), để
 * {@code ScopeSpecifications} lọc theo phạm vi chi nhánh và đối tác.
 */
@Entity
@Table(name = "document")
public class Document extends AuditableEntity {

    @Column(name = "no", nullable = false, length = 40)
    private String no;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 30)
    private DocumentType type;

    @Column(name = "order_id", nullable = false)
    private UUID orderId;

    @Column(name = "shipment_id")
    private UUID shipmentId;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 12)
    private DocumentStatus status;

    @Column(name = "note", length = 1000)
    private String note;

    @Column(name = "submitted_by")
    private UUID submittedBy;

    @Column(name = "approved_by")
    private UUID approvedBy;

    @Column(name = "reject_reason", length = 1000)
    private String rejectReason;

    @Column(name = "current_version", nullable = false)
    private int currentVersion;

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, updatable = false, length = 10)
    private DocumentSource source;

    protected Document() {
    }

    public Document(UUID id, String no, DocumentSource source, UUID createdBy) {
        super(id, createdBy);
        this.no = no;
        this.source = source;
        this.status = DocumentStatus.DRAFT;
        this.currentVersion = 1;
    }

    public void update(DocumentType type, UUID orderId, UUID shipmentId, String note, UUID partnerId, UUID branchId) {
        this.type = type;
        this.orderId = orderId;
        this.shipmentId = shipmentId;
        this.note = note;
        this.partnerId = partnerId;
        this.branchId = branchId;
    }

    /** Gắn chứng từ của đối tác vào lô hàng của đơn. */
    public void linkShipment(UUID shipmentId) {
        this.shipmentId = shipmentId;
    }

    public void submit(UUID actorId) {
        this.status = DocumentStatus.SUBMITTED;
        this.submittedBy = actorId;
        this.rejectReason = null;
    }

    /** Nộp lại sau khi bị từ chối: sang phiên bản mới (data-model.md, máy trạng thái chứng từ). */
    public void bumpVersion() {
        this.currentVersion++;
    }

    public void approve(UUID actorId) {
        this.status = DocumentStatus.APPROVED;
        this.approvedBy = actorId;
    }

    public void reject(String reason) {
        this.status = DocumentStatus.REJECTED;
        this.rejectReason = reason;
    }

    public String getNo() {
        return no;
    }

    public DocumentType getType() {
        return type;
    }

    public UUID getOrderId() {
        return orderId;
    }

    public UUID getShipmentId() {
        return shipmentId;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public DocumentStatus getStatus() {
        return status;
    }

    public String getNote() {
        return note;
    }

    public UUID getSubmittedBy() {
        return submittedBy;
    }

    public UUID getApprovedBy() {
        return approvedBy;
    }

    public String getRejectReason() {
        return rejectReason;
    }

    public DocumentSource getSource() {
        return source;
    }

    public int getCurrentVersion() {
        return currentVersion;
    }
}
