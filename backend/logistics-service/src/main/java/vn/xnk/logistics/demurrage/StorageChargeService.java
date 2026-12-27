package vn.xnk.logistics.demurrage;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Tuple;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.shipment.Container;
import vn.xnk.logistics.shipment.ContainerRepository;
import vn.xnk.logistics.shipment.Shipment;
import vn.xnk.logistics.shipment.ShipmentMode;
import vn.xnk.logistics.shipment.ShipmentRepository;
import vn.xnk.logistics.shipment.ShipmentStatus;

/**
 * Phí lưu container theo lô hàng và danh sách rủi ro (thiết kế 2026-12-26, F2). Chỉ đọc, chỉ lô SEA chưa hủy. Mọi đọc
 * theo người dùng đi qua phạm vi: id ngoài phạm vi trả 404, danh sách chỉ gồm lô trong phạm vi.
 */
@Service
public class StorageChargeService {

    /** Hàng đã giao thì container chắc chắn đã rời cảng, kể cả khi chưa ai nhập ngày lấy container. */
    private static final Set<ShipmentStatus> LEFT_PORT = EnumSet.of(ShipmentStatus.DELIVERED, ShipmentStatus.CLOSED);

    /** Hạn gần nhất (hoặc quá lâu nhất) trước; các khóa sau giữ thứ tự ổn định. */
    private static final Comparator<OpenCharge> NEAREST_FIRST = Comparator
            .comparing((OpenCharge o) -> o.result().lastFreeDate())
            .thenComparing(o -> o.shipment().getNo())
            .thenComparing(o -> o.container().getContainerNo())
            .thenComparing(OpenCharge::kind);

    /** Một loại phí đang chạy của một container. */
    record OpenCharge(Shipment shipment, Container container, StorageKind kind,
            StorageChargeCalculator.Result result) {
    }

    private final ShipmentRepository shipments;
    private final ContainerRepository containers;
    private final EntityManager em;
    private final Clock clock;

    public StorageChargeService(ShipmentRepository shipments, ContainerRepository containers, EntityManager em,
            Clock clock) {
        this.shipments = shipments;
        this.containers = containers;
        this.em = em;
        this.clock = clock;
    }

    /** Mọi loại phí đang theo dõi của mọi container trong lô, tính tới hôm nay. */
    @Transactional(readOnly = true)
    public List<StorageCharge> forShipment(AccessContext ctx, UUID shipmentId) {
        Shipment shipment = shipments.findScopedById(shipmentId, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy lô hàng"));
        if (shipment.getMode() != ShipmentMode.SEA || shipment.getStatus() == ShipmentStatus.CANCELLED) {
            return List.of();
        }
        LocalDate today = BusinessDates.today(clock);
        return containers.findByShipmentIdOrderByContainerNoAsc(shipmentId).stream()
                .flatMap(c -> tracked(shipment, c, today).stream())
                .map(StorageChargeService::toView)
                .toList();
    }

    /**
     * Container đang chạy ngày miễn phí hoặc đã quá, hạn gần nhất trước. Lọc và sắp xếp trên toàn bộ phạm vi rồi mới
     * cắt theo {@code limit}, nên dòng rủi ro nhất không bao giờ bị bỏ sót.
     */
    @Transactional(readOnly = true)
    public List<StorageCharge> risks(AccessContext ctx, UUID branchId, int limit) {
        Specification<Shipment> scope = ScopeSpecifications.<Shipment>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(branchId));
        return openCharges(scope, BusinessDates.today(clock)).stream()
                .limit(limit)
                .map(StorageChargeService::toView)
                .toList();
    }

    /** Mọi loại phí đang chạy (RUNNING, EXPIRING, EXCEEDED) của các lô thỏa {@code filter}; một truy vấn duy nhất. */
    List<OpenCharge> openCharges(Specification<Shipment> filter, LocalDate today) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Tuple> query = cb.createTupleQuery();
        Root<Shipment> s = query.from(Shipment.class);
        Root<Container> c = query.from(Container.class);
        Predicate demurrageOpen = cb.and(cb.isNotNull(s.get("demurrageFreeDays")), cb.isNotNull(s.get("ata")),
                cb.isNull(c.get("gateOutDate")), cb.not(s.get("status").in(LEFT_PORT)));
        Predicate detentionOpen = cb.and(cb.isNotNull(s.get("detentionFreeDays")),
                cb.isNotNull(c.get("gateOutDate")), cb.isNull(c.get("emptyReturnedDate")));
        query.multiselect(s, c).where(cb.and(
                filter.toPredicate(s, query, cb),
                cb.equal(c.get("shipmentId"), s.get("id")),
                cb.equal(s.get("mode"), ShipmentMode.SEA),
                cb.notEqual(s.get("status"), ShipmentStatus.CANCELLED),
                cb.or(demurrageOpen, detentionOpen)));
        return em.createQuery(query).getResultList().stream()
                .flatMap(row -> tracked(row.get(0, Shipment.class), row.get(1, Container.class), today).stream())
                .filter(o -> isOpen(o.result().state()))
                .sorted(NEAREST_FIRST)
                .toList();
    }

    private static boolean isOpen(StorageState state) {
        return state == StorageState.RUNNING || state == StorageState.EXPIRING || state == StorageState.EXCEEDED;
    }

    private static List<OpenCharge> tracked(Shipment s, Container c, LocalDate today) {
        List<OpenCharge> result = new ArrayList<>(2);
        if (s.getDemurrageFreeDays() != null) {
            LocalDate arrived = s.getAta() == null ? null : BusinessDates.businessDate(s.getAta());
            boolean gateOutMissing = arrived != null && c.getGateOutDate() == null
                    && LEFT_PORT.contains(s.getStatus());
            result.add(new OpenCharge(s, c, StorageKind.DEMURRAGE, gateOutMissing
                    ? StorageChargeCalculator.stoppedOnUnknownDate(arrived, s.getDemurrageFreeDays())
                    : StorageChargeCalculator.calculate(arrived, c.getGateOutDate(), s.getDemurrageFreeDays(),
                            s.getDemurrageDailyRate(), today)));
        }
        if (s.getDetentionFreeDays() != null) {
            result.add(new OpenCharge(s, c, StorageKind.DETENTION, StorageChargeCalculator.calculate(
                    c.getGateOutDate(), c.getEmptyReturnedDate(), s.getDetentionFreeDays(),
                    s.getDetentionDailyRate(), today)));
        }
        return result;
    }

    private static StorageCharge toView(OpenCharge o) {
        StorageChargeCalculator.Result r = o.result();
        return new StorageCharge(o.shipment().getId(), o.shipment().getNo(), o.container().getId(),
                o.container().getContainerNo(), o.kind(), r.state(), r.lastFreeDate(), r.daysLeft(),
                r.chargeableDays(), r.estimatedAmount() == null ? null : r.estimatedAmount().toPlainString(),
                o.shipment().getFreeTimeCurrency());
    }
}
