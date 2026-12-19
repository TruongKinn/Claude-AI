package vn.xnk.trade.dashboard;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.trade.contract.Contract;
import vn.xnk.trade.contract.ContractStatus;
import vn.xnk.trade.order.OrderStatus;
import vn.xnk.trade.order.TradeOrder;

/**
 * Số đơn hàng và hợp đồng theo trạng thái cho bảng điều khiển. Chỉ đọc; luôn áp {@link ScopeSpecifications} của
 * người gọi (chi nhánh, đối tác, đồng tiền) nên số liệu không vượt quá phạm vi họ được xem ở các danh sách.
 * Hợp đồng chỉ được đếm khi người gọi có {@code contract:read}; thiếu quyền này thì danh sách hợp đồng rỗng.
 */
@Service
public class OrderDashboardService {

    /** Một cột của biểu đồ đơn hàng: trạng thái và số đơn (0 khi chưa có đơn nào ở trạng thái đó). */
    public record StatusCount(OrderStatus status, long count) {
    }

    public record ContractStatusCount(ContractStatus status, long count) {
    }

    public record OrdersByStatus(Instant generatedAt, long total, List<StatusCount> items,
            List<ContractStatusCount> contracts) {
    }

    private final EntityManager em;

    public OrderDashboardService(EntityManager em) {
        this.em = em;
    }

    @Transactional(readOnly = true)
    public OrdersByStatus ordersByStatus(AccessContext ctx) {
        Map<OrderStatus, Long> orderCounts = countByStatus(ctx, TradeOrder.class, OrderStatus.class);
        // Đủ mọi trạng thái theo thứ tự vòng đời để biểu đồ có trục ổn định giữa các lần tải.
        List<StatusCount> items = java.util.Arrays.stream(OrderStatus.values())
                .map(s -> new StatusCount(s, orderCounts.getOrDefault(s, 0L)))
                .toList();
        List<ContractStatusCount> contracts = List.of();
        if (ctx.hasPermission("contract:read")) {
            Map<ContractStatus, Long> contractCounts = countByStatus(ctx, Contract.class, ContractStatus.class);
            contracts = java.util.Arrays.stream(ContractStatus.values())
                    .map(s -> new ContractStatusCount(s, contractCounts.getOrDefault(s, 0L)))
                    .toList();
        }
        long total = items.stream().mapToLong(StatusCount::count).sum();
        return new OrdersByStatus(Instant.now(), total, items, contracts);
    }

    private <E, S extends Enum<S>> Map<S, Long> countByStatus(AccessContext ctx, Class<E> entity, Class<S> statusType) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Object[]> query = cb.createQuery(Object[].class);
        Root<E> root = query.from(entity);
        Predicate scope = ScopeSpecifications.<E>of(ctx).toPredicate(root, query, cb);
        query.multiselect(root.get("status"), cb.count(root)).where(scope).groupBy(root.get("status"));
        Map<S, Long> counts = new EnumMap<>(statusType);
        for (Object[] row : em.createQuery(query).getResultList()) {
            counts.put(statusType.cast(row[0]), ((Number) row[1]).longValue());
        }
        return counts;
    }
}
