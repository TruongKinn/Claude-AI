package vn.xnk.platform.search;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Một bản ghi tìm kiếm trong {@code platform.search_document}: nguồn sự thật của chỉ mục OpenSearch (R16).
 * Mang {@code branchId}, {@code partnerId}, {@code currency} để {@code ScopeSpecifications} lọc được.
 * Đối tác: {@code partnerId} trùng {@code id} của đối tác.
 */
@Entity
@Table(name = "search_document")
public class SearchDocument {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "doc_type", nullable = false, length = 16)
    private String docType;

    @Column(name = "branch_id")
    private UUID branchId;

    @Column(name = "partner_id")
    private UUID partnerId;

    @Column(name = "currency", length = 3)
    private String currency;

    @Column(name = "no", length = 64)
    private String no;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "body", length = 2000)
    private String body;

    @Column(name = "status", length = 64)
    private String status;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SearchDocument() {
        // Dành cho JPA.
    }

    public SearchDocument(UUID id, String docType, Instant updatedAt) {
        this.id = id;
        this.docType = docType;
        this.updatedAt = updatedAt;
        this.title = docType;
    }

    /** Cập nhật từng trường có giá trị mới; trường null giữ nguyên (sự kiện một phần không xóa dữ liệu cũ). */
    public void merge(String no, String title, String body, String status, UUID branchId, UUID partnerId,
            String currency, Instant at) {
        if (no != null) {
            this.no = no;
        }
        if (title != null) {
            this.title = title;
        }
        if (body != null) {
            this.body = body;
        }
        if (status != null) {
            this.status = status;
        }
        if (branchId != null) {
            this.branchId = branchId;
        }
        if (partnerId != null) {
            this.partnerId = partnerId;
        }
        if (currency != null) {
            this.currency = currency;
        }
        this.updatedAt = at;
    }

    public UUID getId() {
        return id;
    }

    public String getDocType() {
        return docType;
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

    public String getNo() {
        return no;
    }

    public String getTitle() {
        return title;
    }

    public String getBody() {
        return body;
    }

    public String getStatus() {
        return status;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
