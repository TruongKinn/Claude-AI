package vn.xnk.trade.order;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Đơn hàng đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404 (FR-004). */
public interface TradeOrderRepository extends JpaRepository<TradeOrder, UUID>, ScopedRepository<TradeOrder, UUID> {
}
