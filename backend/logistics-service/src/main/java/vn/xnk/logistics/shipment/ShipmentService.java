package vn.xnk.logistics.shipment;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.common.LogisticsEventPublisher;
import vn.xnk.logistics.document.PartnerDocumentLinker;
import vn.xnk.logistics.ref.RefOrder;
import vn.xnk.logistics.ref.RefOrderRepository;
import vn.xnk.logistics.shipment.ShipmentDtos.ContainerMilestones;
import vn.xnk.logistics.shipment.ShipmentDtos.FreeTime;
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

    /** Không âm, tối đa 15 chữ số phần nguyên và 4 số lẻ. */
    private static final Pattern RATE = Pattern.compile("\\d{1,15}(\\.\\d{1,4})?");

    private final ShipmentRepository shipments;
    private final ShipmentEtaHistoryRepository etaHistory;
    private final ContainerRepository containers;
    private final ShipmentStatusHistoryRepository history;
    private final RefOrderRepository orders;
    private final LogisticsEventPublisher events;
    private final PartnerDocumentLinker partnerDocuments;
    private final Clock clock;

    public ShipmentService(ShipmentRepository shipments, ContainerRepository containers,
            ShipmentStatusHistoryRepository history, ShipmentEtaHistoryRepository etaHistory,
            RefOrderRepository orders, LogisticsEventPublisher events, PartnerDocumentLinker partnerDocuments,
            Clock clock) {
        this.shipments = shipments;
        this.etaHistory = etaHistory;
        this.containers = containers;
        this.history = history;
        this.orders = orders;
        this.events = events;
        this.partnerDocuments = partnerDocuments;
        this.clock = clock;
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
        partnerDocuments.linkOrderDocuments(ctx, order.getId());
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
        if (to == ShipmentStatus.CANCELLED) {
            // Đơn có thể chỉ còn một lô: chứng từ đối tác chưa gắn hoặc gắn vào lô vừa hủy chuyển sang lô đó.
            partnerDocuments.linkOrderDocuments(ctx, shipment.getOrderId());
        }
        Map<String, Object> payload = new HashMap<>();
        payload.put("shipmentId", shipment.getId().toString());
        payload.put("no", shipment.getNo());
        payload.put("orderId", shipment.getOrderId().toString());
        payload.put("partnerId", shipment.getPartnerId().toString());
        payload.put("branchId", shipment.getBranchId().toString());
        payload.put("fromStatus", from.name());
        payload.put("toStatus", to.name());
        payload.put("atd", iso(shipment.getAtd()));
        payload.put("ata", iso(shipment.getAta()));
        events.publish(EVENT_STATUS_CHANGED, "Shipment", shipment.getId(), actor(ctx), payload);
        return toView(shipment);
    }

    /**
     * Thay toàn bộ danh sách container (PUT). Số container phải duy nhất trong lô hàng (FR-016). Container còn trong
     * danh sách giữ nguyên id và các mốc ngày; chỉ container không còn trong danh sách mới bị xóa.
     */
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
        Map<String, Container> removed = containers.findByShipmentIdOrderByContainerNoAsc(id).stream()
                .collect(Collectors.toMap(c -> ContainerRules.normalize(c.getContainerNo()), Function.identity()));
        List<Container> kept = new ArrayList<>();
        for (ShipmentDtos.Container c : desired) {
            String no = ContainerRules.normalize(c.containerNo());
            Container existing = removed.remove(no);
            if (existing == null) {
                kept.add(new Container(Ids.newUuidV7(), id, no, trim(c.type()), trim(c.sealNo())));
            } else {
                existing.updateDetails(trim(c.type()), trim(c.sealNo()));
                kept.add(existing);
            }
        }
        containers.deleteAll(removed.values());
        List<Container> saved = containers.saveAll(kept);
        touchAndFlush(ctx, shipment);
        return saved.stream().map(ShipmentService::toContainerView).toList();
    }

    /**
     * Ghi ngày lấy container và ngày trả vỏ; null là xóa mốc. Vẫn cho ghi khi lô đã giao hoặc đã đóng vì vỏ thường
     * được trả sau đó. Tăng phiên bản lô hàng để không ghi đè lẫn nhau với việc thay danh sách container.
     */
    @Transactional
    @Audited(action = "shipment.container_milestones", entityType = "Shipment")
    public ShipmentDtos.Container setContainerMilestones(AccessContext ctx, UUID id, UUID containerId,
            ContainerMilestones cmd) {
        Shipment shipment = findScoped(ctx, id);
        Container container = containers.findByIdAndShipmentId(containerId, id)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy container"));
        requireNotCancelled(shipment);
        if (shipment.getMode() != ShipmentMode.SEA) {
            throw invalid("gateOutDate", "Mốc lưu container chỉ áp dụng cho lô đường biển");
        }
        LocalDate today = BusinessDates.today(clock);
        LocalDate gateOut = cmd.gateOutDate();
        LocalDate returned = cmd.emptyReturnedDate();
        if (gateOut != null) {
            if (gateOut.isAfter(today)) {
                throw invalid("gateOutDate", "Ngày lấy container không được ở tương lai");
            }
            if (shipment.getAta() != null && gateOut.isBefore(BusinessDates.businessDate(shipment.getAta()))) {
                throw invalid("gateOutDate", "Ngày lấy container không được trước ngày đến cảng");
            }
        }
        if (returned != null) {
            if (gateOut == null) {
                throw invalid("emptyReturnedDate", "Cần có ngày lấy container trước khi ghi ngày trả vỏ");
            }
            if (returned.isBefore(gateOut)) {
                throw invalid("emptyReturnedDate", "Ngày trả vỏ không được trước ngày lấy container");
            }
            if (returned.isAfter(today)) {
                throw invalid("emptyReturnedDate", "Ngày trả vỏ không được ở tương lai");
            }
        }
        container.setMilestones(gateOut, returned);
        touchAndFlush(ctx, shipment);
        return toContainerView(container);
    }

    /** Thay toàn bộ ngày miễn phí và đơn giá lưu container (PUT); chỉ lô SEA. */
    @Transactional
    @Audited(action = "shipment.free_time", entityType = "Shipment")
    public View setFreeTime(AccessContext ctx, UUID id, long expectedVersion, FreeTime cmd) {
        Shipment shipment = findScoped(ctx, id);
        checkVersion(shipment, expectedVersion);
        requireNotCancelled(shipment);
        if (shipment.getMode() != ShipmentMode.SEA) {
            throw invalid("mode", "Phí lưu container chỉ áp dụng cho lô đường biển");
        }
        BigDecimal demurrageRate = parseRate("demurrageDailyRate", cmd.demurrageDailyRate());
        BigDecimal detentionRate = parseRate("detentionDailyRate", cmd.detentionDailyRate());
        if ((demurrageRate != null || detentionRate != null) && cmd.currency() == null) {
            throw invalid("currency", "Bắt buộc chọn đồng tiền khi có đơn giá");
        }
        shipment.setFreeTime(cmd.demurrageFreeDays(), cmd.detentionFreeDays(), demurrageRate, detentionRate,
                cmd.currency());
        touchAndFlush(ctx, shipment);
        return toView(shipment);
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

    private static void requireNotCancelled(Shipment shipment) {
        if (shipment.getStatus() == ShipmentStatus.CANCELLED) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Lô hàng đã hủy, không sửa được");
        }
    }

    /** Ghi người sửa và tăng phiên bản; người khác vừa sửa cùng lô thì trả 409 thay vì ghi đè. */
    private void touchAndFlush(AccessContext ctx, Shipment shipment) {
        shipment.touch(ctx.userId());
        try {
            shipments.saveAndFlush(shipment);
        } catch (ObjectOptimisticLockingFailureException ex) {
            throw versionConflict();
        }
    }

    private static BigDecimal parseRate(String field, String raw) {
        String value = trim(raw);
        if (value == null) {
            return null;
        }
        if (!RATE.matcher(value).matches()) {
            throw invalid(field, "Đơn giá phải là số không âm, tối đa 4 số lẻ");
        }
        return new BigDecimal(value).setScale(4);
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }

    private static ApiException versionConflict() {
        return new ApiException(ErrorCode.VERSION_CONFLICT,
                "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
    }

    private static void checkVersion(Shipment shipment, long expectedVersion) {
        if (shipment.getVersion() != expectedVersion) {
            throw versionConflict();
        }
    }

    private View toView(Shipment s) {
        List<ShipmentDtos.Container> items = containers.findByShipmentIdOrderByContainerNoAsc(s.getId()).stream()
                .map(ShipmentService::toContainerView)
                .toList();
        return new View(s.getId(), s.getNo(), s.getOrderId(), s.getMode(), s.getCarrier(), s.getBlNo(), s.getAwbNo(),
                s.getEtd(), s.getEta(), s.getAtd(), s.getAta(), s.getStatus(), s.getBranchId(), s.getPartnerId(),
                items, toFreeTimeView(s), s.getVersion());
    }

    private static FreeTime toFreeTimeView(Shipment s) {
        return new FreeTime(s.getDemurrageFreeDays(), s.getDetentionFreeDays(), plain(s.getDemurrageDailyRate()),
                plain(s.getDetentionDailyRate()), s.getFreeTimeCurrency());
    }

    private static ShipmentDtos.Container toContainerView(Container c) {
        return new ShipmentDtos.Container(c.getContainerNo(), c.getType(), c.getSealNo(), c.getId(), c.getGateOutDate(),
                c.getEmptyReturnedDate());
    }

    private static EventEnvelope.Actor actor(AccessContext ctx) {
        return EventEnvelope.Actor.user(ctx.userId(), null, null);
    }

    private static String iso(Instant instant) {
        return instant == null ? null : instant.toString();
    }

    private static String plain(BigDecimal value) {
        return value == null ? null : value.toPlainString();
    }

    private static String newNo() {
        return "LH-" + Ids.newUuidV7().toString().substring(28).toUpperCase();
    }

    private static String trim(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
