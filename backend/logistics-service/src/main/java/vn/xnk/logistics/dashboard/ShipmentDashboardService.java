package vn.xnk.logistics.dashboard;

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
import vn.xnk.logistics.shipment.Shipment;
import vn.xnk.logistics.shipment.ShipmentStatus;

/**
 * Số lô hàng đang đi theo trạng thái vận chuyển. "Đang đi" gồm các trạng thái chưa kết thúc (không tính DELIVERED,
 * CLOSED, CANCELLED). Chỉ đọc; luôn áp {@link ScopeSpecifications} của người gọi.
 */
@Service
public class ShipmentDashboardService {

    /** Trạng thái còn đang trong hành trình, theo thứ tự vòng đời. */
    static final List<ShipmentStatus> IN_FLIGHT = List.of(ShipmentStatus.PLANNED, ShipmentStatus.BOOKED,
            ShipmentStatus.IN_TRANSIT, ShipmentStatus.ARRIVED, ShipmentStatus.CUSTOMS_CLEARANCE);

    public record StatusCount(ShipmentStatus status, long count) {
    }

    public record ShipmentsInFlight(Instant generatedAt, long total, List<StatusCount> items) {
    }

    private final EntityManager em;

    public ShipmentDashboardService(EntityManager em) {
        this.em = em;
    }

    @Transactional(readOnly = true)
    public ShipmentsInFlight inFlight(AccessContext ctx) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Object[]> query = cb.createQuery(Object[].class);
        Root<Shipment> root = query.from(Shipment.class);
        Predicate scope = ScopeSpecifications.<Shipment>of(ctx).toPredicate(root, query, cb);
        query.multiselect(root.get("status"), cb.count(root))
                .where(cb.and(scope, root.get("status").in(IN_FLIGHT)))
                .groupBy(root.get("status"));

        Map<ShipmentStatus, Long> counts = new EnumMap<>(ShipmentStatus.class);
        for (Object[] row : em.createQuery(query).getResultList()) {
            counts.put((ShipmentStatus) row[0], ((Number) row[1]).longValue());
        }
        List<StatusCount> items = IN_FLIGHT.stream()
                .map(s -> new StatusCount(s, counts.getOrDefault(s, 0L)))
                .toList();
        return new ShipmentsInFlight(Instant.now(), items.stream().mapToLong(StatusCount::count).sum(), items);
    }
}
