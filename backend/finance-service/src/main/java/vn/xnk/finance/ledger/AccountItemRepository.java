package vn.xnk.finance.ledger;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.xnk.common.security.ScopedRepository;

public interface AccountItemRepository extends JpaRepository<AccountItem, UUID>, ScopedRepository<AccountItem, UUID> {

    List<AccountItem> findAllByOrderId(UUID orderId);

    List<AccountItem> findAllByOrderIdAndKind(UUID orderId, String kind);

    List<AccountItem> findAllByOrderIdIn(Collection<UUID> orderIds);

    /** Khoản đang mở có hạn không muộn hơn {@code latest}; số dư đã mã hóa nên khoản hết số dư lọc ở nơi gọi. */
    @Query("select a.id from AccountItem a where a.status in ('OPEN', 'PARTIAL') and a.dueDate <= :latest order by a.id")
    List<UUID> findActiveIdsDueOnOrBefore(@Param("latest") LocalDate latest);

    /**
     * Khoản mở không phải VND, theo id, kèm số dư còn lại. Số dư được mã hóa nên không lọc {@code > 0} trong SQL;
     * việc lọc làm ở {@link #findRevaluableIds()}.
     */
    @Query("select a.id, a.outstandingAmount from AccountItem a where a.status in ('OPEN', 'PARTIAL') "
            + "and a.currency <> 'VND' order by a.id")
    List<Object[]> findOpenNonVndBalances();

    /** Khoản mở có số dư và không phải VND, theo thứ tự id: thứ tự ổn định để chạy lại từ điểm dừng (R21). */
    default List<UUID> findRevaluableIds() {
        return findOpenNonVndBalances().stream()
                .filter(row -> ((BigDecimal) row[1]) != null && ((BigDecimal) row[1]).signum() > 0)
                .map(row -> (UUID) row[0])
                .toList();
    }
}
