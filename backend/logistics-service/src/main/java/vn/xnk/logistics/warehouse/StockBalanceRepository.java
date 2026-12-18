package vn.xnk.logistics.warehouse;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Cập nhật tồn kho nguyên tử (FR-017). {@link #applyDelta} chỉ cập nhật khi kết quả không âm, nên hai giao dịch
 * đồng thời không thể cùng xuất phần tồn đã mất; CHECK ở cơ sở dữ liệu là lớp chặn cuối.
 */
public interface StockBalanceRepository extends JpaRepository<StockBalance, StockBalanceKey>,
        JpaSpecificationExecutor<StockBalance> {

    /** Đảm bảo có dòng tồn (0) trước khi cập nhật có điều kiện; đồng thời hai lần chèn không lỗi. */
    @Modifying
    @Query(value = "INSERT INTO stock_balance (warehouse_id, product_id, branch_id, quantity, updated_at) "
            + "VALUES (:warehouseId, :productId, :branchId, 0, now()) "
            + "ON CONFLICT (warehouse_id, product_id) DO NOTHING", nativeQuery = true)
    int insertIfAbsent(@Param("warehouseId") UUID warehouseId, @Param("productId") UUID productId,
            @Param("branchId") UUID branchId);

    /** @return số dòng cập nhật: 0 nghĩa là tồn không đủ cho lượng xuất. */
    @Modifying
    @Query("update StockBalance b set b.quantity = b.quantity + :delta, b.updatedAt = :now "
            + "where b.warehouseId = :warehouseId and b.productId = :productId and b.quantity + :delta >= 0")
    int applyDelta(@Param("warehouseId") UUID warehouseId, @Param("productId") UUID productId,
            @Param("delta") BigDecimal delta, @Param("now") Instant now);
}
