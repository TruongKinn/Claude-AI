package vn.xnk.logistics.warehouse;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

/** Khóa ghép của {@link StockBalance}: kho và sản phẩm. */
public class StockBalanceKey implements Serializable {

    private UUID warehouseId;
    private UUID productId;

    protected StockBalanceKey() {
    }

    public StockBalanceKey(UUID warehouseId, UUID productId) {
        this.warehouseId = warehouseId;
        this.productId = productId;
    }

    public UUID getWarehouseId() {
        return warehouseId;
    }

    public UUID getProductId() {
        return productId;
    }

    @Override
    public boolean equals(Object o) {
        return o instanceof StockBalanceKey other
                && Objects.equals(warehouseId, other.warehouseId)
                && Objects.equals(productId, other.productId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(warehouseId, productId);
    }
}
