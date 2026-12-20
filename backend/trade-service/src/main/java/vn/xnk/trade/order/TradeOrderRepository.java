package vn.xnk.trade.order;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.xnk.common.security.ScopedRepository;

/** Đơn hàng đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404 (FR-004). */
public interface TradeOrderRepository extends JpaRepository<TradeOrder, UUID>, ScopedRepository<TradeOrder, UUID> {

    /** Khóa dòng đơn để hai lần chạy AI không cùng duyệt một đơn. Chỉ dùng cho tiến trình nội bộ (không theo phạm vi). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from TradeOrder o where o.id = :id")
    Optional<TradeOrder> lockById(@Param("id") UUID id);

    List<TradeOrder> findByContractIdAndStatusIn(UUID contractId, Collection<OrderStatus> statuses);

    boolean existsByPartnerIdAndApprovalMode(UUID partnerId, ApprovalMode approvalMode);
}
