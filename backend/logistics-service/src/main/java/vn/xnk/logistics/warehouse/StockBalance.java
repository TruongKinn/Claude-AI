package vn.xnk.logistics.warehouse;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Tồn kho theo kho và sản phẩm (data-model.md mục 3). Chỉ đổi qua {@link StockBalanceRepository} trong cùng
 * transaction với {@link StockMovement}; không có setter để không sửa tồn ngoài luồng biến động.
 */
@Entity
@Table(name = "stock_balance")
@IdClass(StockBalanceKey.class)
public class StockBalance {

    @Id
    @Column(name = "warehouse_id", nullable = false, updatable = false)
    private UUID warehouseId;

    @Id
    @Column(name = "product_id", nullable = false, updatable = false)
    private UUID productId;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Column(name = "quantity", nullable = false, precision = 19, scale = 4)
    private BigDecimal quantity;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected StockBalance() {
    }

    public UUID getWarehouseId() {
        return warehouseId;
    }

    public UUID getProductId() {
        return productId;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public BigDecimal getQuantity() {
        return quantity;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
