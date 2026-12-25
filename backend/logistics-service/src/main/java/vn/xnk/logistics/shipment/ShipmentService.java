package vn.xnk.logistics.shipment;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.common.LogisticsEventPublisher;
import vn.xnk.logistics.ref.RefOrder;
import vn.xnk.logistics.ref.RefOrderRepository;
import vn.xnk.logistics.shipment.ShipmentDtos.HistoryView;
import vn.xnk.logistics.shipment.ShipmentDtos.StatusChange;
import vn.xnk.logistics.shipment.ShipmentDtos.View;
import vn.xnk.logistics.shipment.ShipmentDtos.Write;

/**
 * Lô hàng: tạo từ đơn đã duyệt, sửa thông tin vận chuyển, quản lý container, chuyển trạng thái, ghi lịch sử và
 * phát {@code shipment.status_changed} qua outbox (FR-016, contracts/events.md mục 2).
 * Mọi đọc đi qua phạm vi: id ngoài phạm vi trả 404.
 */
@Service
public class ShipmentService {

    static final String EVENT_STATUS_CHANGED = "shipment.status_changed";

    private final ShipmentRepository shipments;
    private final ShipmentEtaHistoryRepository etaHistory;
    private final ContainerRepository containers;
    private final ShipmentStatusHistoryRepository history;
    private final RefOrderRepository orders;
    private final LogisticsEventPublisher events;

    public ShipmentService(ShipmentRepository shipments, ContainerRepository containers,
            ShipmentStatusHistoryRepository history, ShipmentEtaHistoryRepository etaHistory,
            RefOrderRepository orders, LogisticsEventPublisher events) {
        this.shipments = shipments;
        this.etaHistory = etaHistory;
        this.containers = containers;
        this.history = history;
        this.orders = orders;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public CursorPage<View> list(AccessContext ctx, ShipmentStatus status, UUID orderId, ShipmentMode mode,
            UUID branchId, String cursor, int limit) {
        Specification<Shipment> spec = ScopeSpecifications.<Shipment>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(branchId))
                .and((root, query, cb) -> cursor == null || cursor.isBlank()
                        ? cb.conjunction()
                        : cb.greaterThan(root.get("id"), CursorCodec.decode(cursor).id()));
        if (status != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        if (orderId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("orderId"), orderId));
        }
        if (mode != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("mode"), mode));
        }
        List<Shipment> fetched = shipments.findAll(spec, PageRequest.of(0, limit + 1, Sort.by("id"))).getContent();
        CursorPage<Shipment> page = CursorPage.of(fetched, limit,
                s -> CursorCodec.encode(s.getId().toString(), s.getId()));
        return new CursorPage<>(page.items().stream().map(this::toView).toList(), page.nextCursor());
    }

    @Transactional(readOnly = true)
    public View get(AccessContext ctx, UUID id) {
        return toView(findScoped(ctx, id));
    }

    @Transactional
    @Audited(action = "shipment.create", entityType = "Shipment")
    public View create(AccessContext ctx, UUID id, Write cmd) {
        RefOrder order = findApprovedOrder(ctx, cmd.orderId());
        Shipment shipment = new Shipment(id, newNo(), order.getId(), order.getBranchId(), order.getPartnerId(),
                ctx.userId());
        shipment.updateDetails(cmd.mode(), trim(cmd.carrier()), trim(cmd.blNo()), trim(cmd.awbNo()), cmd.etd(),
                cmd.eta());
        shipments.saveAndFlush(shipment);
        history.save(new ShipmentStatusHistory(Ids.newUuidV7(), id, null, ShipmentStatus.PLANNED, ctx.userId(),
                null, Instant.now()));
        return toView(shipment);
    }

    @Transactional
    @Audited(action = "shipment.update", entityType = "Shipment")
    public View update(AccessContext ctx, UUID id, long expectedVersion, Write cmd) {
        Shipment shipment = findScoped(ctx, id);
        checkVersion(shipment, expectedVersion);
        if (!ShipmentStateMachine.isEtaEditable(shipment.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Không sửa lô hàng khi đã " + shipment.getStatus());
        }
        if (!shipment.getOrderId().equals(cmd.orderId())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("orderId", "Không được đổi đơn hàng của lô hàng");
        }
        boolean departed = !ShipmentStateMachine.isDetailsEditable(shipment.getStatus());
        if (departed && !onlyEtaChanges(shipment, cmd)) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Sau khi lô hàng đã đi chỉ được sửa ETA, hiện tại: " + shipment.getStatus());
        }
        if (!Objects.equals(shipment.getEta(), cmd.eta())) {
            etaHistory.save(new ShipmentEtaHistory(Ids.newUuidV7(), id, shipment.getEta(), cmd.eta(), ctx.userId(),
                    Instant.now()));
        }
        shipment.updateDetails(cmd.mode(), trim(cmd.carrier()), trim(cmd.blNo()), trim(cmd.awbNo()), cmd.etd(),
                cmd.eta());
        shipment.touch(ctx.userId());
        shipments.saveAndFlush(shipment);
        return toView(shipment);
    }

    /** Chuyển trạng thái; ghi lịch sử và sự kiện trong cùng transaction (outbox, R10). */
    @Transactional
    @Audited(action = "shipment.status", entityType = "Shipment")
    public View changeStatus(AccessContext ctx, UUID id, long expectedVersion, StatusChange cmd) {
        Shipment shipment = findScoped(ctx, id);
        checkVersion(shipment, expectedVersion);
        ShipmentStatus from = shipment.getStatus();
        ShipmentStatus to = ShipmentStateMachine.next(from, cmd.toStatus());
        Instant now = Instant.now();
        shipment.moveTo(to, now);
        shipment.touch(ctx.userId());
        shipments.saveAndFlush(shipment);
        history.save(new ShipmentStatusHistory(Ids.newUuidV7(), id, from, to, ctx.userId(), trim(cmd.note()), now));
        events.publish(EVENT_STATUS_CHANGED, "Shipment", shipment.getId(), actor(ctx), Map.of(
                "shipmentId", shipment.getId().toString(),
                "no", shipment.getNo(),
                "orderId", shipment.getOrderId().toString(),
                "partnerId", shipment.getPartnerId().toString(),
                "branchId", shipment.getBranchId().toString(),
                "fromStatus", from.name(),
                "toStatus", to.name()));
        return toView(shipment);
    }

    /** Thay toàn bộ danh sách container (PUT). Số container phải duy nhất trong lô hàng (FR-016). */
    @Transactional
    @Audited(action = "shipment.containers", entityType = "Shipment")
    public List<ShipmentDtos.Container> setContainers(AccessContext ctx, UUID id,
            List<ShipmentDtos.Container> desired) {
        Shipment shipment = findScoped(ctx, id);
        if (!ShipmentStateMachine.isContainerEditable(shipment.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Không sửa container khi lô hàng " + shipment.getStatus());
        }
        ContainerRules.requireUnique(desired);
        containers.deleteByShipmentId(id);
        containers.flush();
        List<Container> saved = containers.saveAllAndFlush(desired.stream()
                .map(c -> new Container(Ids.newUuidV7(), id, ContainerRules.normalize(c.containerNo()),
                        trim(c.type()), trim(c.sealNo())))
                .toList());
        shipment.touch(ctx.userId());
        shipments.saveAndFlush(shipment);
        return saved.stream().map(ShipmentService::toContainerView).toList();
    }

    @Transactional(readOnly = true)
    public List<HistoryView> history(AccessContext ctx, UUID id) {
        Shipment shipment = findScoped(ctx, id);
        return history.findByShipmentIdOrderByAtAscIdAsc(shipment.getId()).stream()
                .map(h -> new HistoryView(h.getFromStatus(), h.getToStatus(), h.getActorId(), h.getNote(),
                        h.getAt()))
                .toList();
    }

    private Shipment findScoped(AccessContext ctx, UUID id) {
        return shipments.findScopedById(id, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy lô hàng"));
    }

    /** Đơn phải nằm trong phạm vi và đã duyệt (R9, data-model.md mục 3). Ngoài phạm vi trả 404. */
    private RefOrder findApprovedOrder(AccessContext ctx, UUID orderId) {
        RefOrder order = orders.findById(orderId)
                .filter(o -> ScopeSpecifications.allows(ctx, o.getBranchId(), o.getPartnerId(), o.getCurrency()))
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đơn hàng"));
        if (!"APPROVED".equals(order.getStatus())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("orderId", "Chỉ tạo lô hàng từ đơn đã duyệt");
        }
        return order;
    }

    /** Sau khi đi, mọi trường ngoài ETA phải giữ nguyên. */
    private static boolean onlyEtaChanges(Shipment shipment, Write cmd) {
        return shipment.getMode() == cmd.mode()
                && Objects.equals(shipment.getCarrier(), trim(cmd.carrier()))
                && Objects.equals(shipment.getBlNo(), trim(cmd.blNo()))
                && Objects.equals(shipment.getAwbNo(), trim(cmd.awbNo()))
                && Objects.equals(shipment.getEtd(), cmd.etd());
    }

    private static void checkVersion(Shipment shipment, long expectedVersion) {
        if (shipment.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
    }

    private View toView(Shipment s) {
        List<ShipmentDtos.Container> items = containers.findByShipmentIdOrderByContainerNoAsc(s.getId()).stream()
                .map(ShipmentService::toContainerView)
                .toList();
        return new View(s.getId(), s.getNo(), s.getOrderId(), s.getMode(), s.getCarrier(), s.getBlNo(), s.getAwbNo(),
                s.getEtd(), s.getEta(), s.getAtd(), s.getAta(), s.getStatus(), s.getBranchId(), s.getPartnerId(),
                items, s.getVersion());
    }

    private static ShipmentDtos.Container toContainerView(Container c) {
        return new ShipmentDtos.Container(c.getContainerNo(), c.getType(), c.getSealNo());
    }

    private static EventEnvelope.Actor actor(AccessContext ctx) {
        return EventEnvelope.Actor.user(ctx.userId(), null, null);
    }

    private static String newNo() {
        return "LH-" + Ids.newUuidV7().toString().substring(28).toUpperCase();
    }

    private static String trim(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
