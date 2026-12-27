package vn.xnk.finance.ref;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.xnk.common.security.ScopedRepository;

public interface RefOrderRepository extends JpaRepository<RefOrder, UUID>, ScopedRepository<RefOrder, UUID> {

    Optional<RefOrder> findFirstByNo(String no);

    /**
     * Đơn nhập chưa hủy của các chi nhánh, có ít nhất một trong các sản phẩm, ngày đơn không sau {@code latest}. Không áp phạm vi
     * người gọi: chỉ dùng để tính giá vốn bình quân của chi nhánh, không trả các đơn này ra ngoài.
     */
    @Query("select o from RefOrder o where o.direction = 'IMPORT' and o.status <> 'CANCELLED' and o.branchId in :branches "
            + "and o.orderDate <= :latest and exists (select 1 from RefOrderLine l where l.orderId = o.id "
            + "and l.productId in :products)")
    List<RefOrder> findImportsOfProducts(@Param("branches") Collection<UUID> branches,
            @Param("products") Collection<UUID> products, @Param("latest") LocalDate latest);
}
