package vn.xnk.logistics.warehouse;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Biến động kho. Chỉ thêm (trigger ở V2 chặn sửa và xóa). {@code quantity} của ADJUST có thể âm. */
@Entity
@Table(name = "stock_movement")
public class StockMovement {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "warehouse_id", nullable = false, updatable = false)
    private UUID warehouseId;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Column(name = "product_id", nullable = false, updatable = false)
    private UUID productId;

    @Column(name = "shipment_id", updatable = false)
    private UUID shipmentId;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 6, updatable = false)
    private StockMovementType type;

    @Column(name = "quantity", nullable = false, precision = 19, scale = 4, updatable = false)
    private BigDecimal quantity;

    @Column(name = "reference", length = 200, updatable = false)
    private String reference;

    @Column(name = "occurred_at", nullable = false, updatable = false)
    private Instant occurredAt;

    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    protected StockMovement() {
    }

    public StockMovement(UUID id, UUID warehouseId, UUID branchId, UUID productId, UUID shipmentId,
            StockMovementType type, BigDecimal quantity, String reference, Instant occurredAt, UUID createdBy) {
        this.id = id;
        this.warehouseId = warehouseId;
        this.branchId = branchId;
        this.productId = productId;
        this.shipmentId = shipmentId;
        this.type = type;
        this.quantity = quantity;
        this.reference = reference;
        this.occurredAt = occurredAt;
        this.createdBy = createdBy;
    }

    public UUID getId() {
        return id;
    }

    public UUID getWarehouseId() {
        return warehouseId;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public UUID getProductId() {
        return productId;
    }

    public UUID getShipmentId() {
        return shipmentId;
    }

    public StockMovementType getType() {
        return type;
    }

    public BigDecimal getQuantity() {
        return quantity;
    }

    public String getReference() {
        return reference;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }
}
