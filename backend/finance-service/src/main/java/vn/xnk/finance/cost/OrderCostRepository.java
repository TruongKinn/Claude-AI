package vn.xnk.finance.cost;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderCostRepository extends JpaRepository<OrderCost, UUID> {

    List<OrderCost> findTop200ByOrderIdOrderByCreatedAtDescIdDesc(UUID orderId);

    Optional<OrderCost> findByIdAndOrderId(UUID id, UUID orderId);

    long countByOrderId(UUID orderId);

    /** Chi phí VND còn hiệu lực; không nạp và giải mã số tiền gốc. */
    record BaseCostRow(UUID orderId, BigDecimal baseAmount) {
    }

    @Query("select c.orderId, c.baseAmount from OrderCost c where c.orderId in :orderIds and c.voided = false")
    List<BaseCostRow> findActiveBaseCosts(@Param("orderIds") Collection<UUID> orderIds);
}
