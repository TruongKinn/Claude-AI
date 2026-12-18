package vn.xnk.finance.ledger;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import vn.xnk.common.security.ScopedRepository;

public interface AccountItemRepository extends JpaRepository<AccountItem, UUID>, ScopedRepository<AccountItem, UUID> {

    List<AccountItem> findAllByOrderId(UUID orderId);

    List<AccountItem> findAllByOrderIdAndKind(UUID orderId, String kind);

    /** Khoản mở có số dư và không phải VND, theo thứ tự id: thứ tự ổn định để chạy lại từ điểm dừng (R21). */
    @Query("select a.id from AccountItem a where a.status in ('OPEN', 'PARTIAL') and a.outstandingAmount > 0 "
            + "and a.currency <> 'VND' order by a.id")
    List<UUID> findRevaluableIds();
}
