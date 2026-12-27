package vn.xnk.finance.ref;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Bản sao đơn hàng cho phạm vi và tra cứu (data-model.md ref_order), cập nhật từ order.approved và order.cancelled. */
@Entity
@Table(name = "ref_order")
public class RefOrder {

    public static final String IMPORT = "IMPORT";
    public static final String EXPORT = "EXPORT";
    public static final String CANCELLED = "CANCELLED";

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "no", nullable = false, length = 40)
    private String no;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "direction", nullable = false, length = 10)
    private String direction;

    @Column(name = "status", nullable = false, length = 12)
    private String status;

    /** Ngày đơn; trống với đơn cũ không suy ra được từ công nợ. */
    @Column(name = "order_date")
    private LocalDate orderDate;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected RefOrder() {
    }

    public RefOrder(UUID id, String no, UUID partnerId, UUID branchId, String currency, String direction,
            String status, LocalDate orderDate) {
        this.id = id;
        this.no = no;
        this.partnerId = partnerId;
        this.branchId = branchId;
        this.currency = currency;
        this.direction = direction;
        this.status = status;
        this.orderDate = orderDate;
        this.updatedAt = Instant.now();
    }

    public void cancel() {
        this.status = CANCELLED;
        this.updatedAt = Instant.now();
    }

    public boolean isCancelled() {
        return CANCELLED.equals(status);
    }

    public LocalDate getOrderDate() {
        return orderDate;
    }

    public UUID getId() {
        return id;
    }

    public String getNo() {
        return no;
    }

    public UUID getPartnerId() {
        return partnerId;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public String getCurrency() {
        return currency;
    }

    public String getDirection() {
        return direction;
    }

    public String getStatus() {
        return status;
    }
}
