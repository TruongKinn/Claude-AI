package vn.xnk.trade.order;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.Ids;
import vn.xnk.common.util.Money;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.trade.common.CursorSupport;
import vn.xnk.trade.common.Direction;
import vn.xnk.trade.common.TradeEventPublisher;
import vn.xnk.trade.contract.ApprovalPolicy;
import vn.xnk.trade.contract.Contract;
import vn.xnk.trade.contract.ContractRepository;
import vn.xnk.trade.contract.ContractStatus;
import vn.xnk.trade.contract.PaymentTerms;
import vn.xnk.trade.order.OrderDtos.OrderLineView;
import vn.xnk.trade.order.OrderDtos.OrderLineWrite;
import vn.xnk.trade.order.OrderDtos.OrderView;
import vn.xnk.trade.order.OrderDtos.OrderWrite;
import vn.xnk.trade.ref.RefProduct;
import vn.xnk.trade.ref.RefProductRepository;
import vn.xnk.common.util.BusinessDates;

/**
 * Đơn hàng (FR-008). Chỉ tạo đơn khi hợp đồng APPROVED và còn hiệu lực. Đơn đang có không bị hủy khi hợp đồng đổi,
 * nhưng không được duyệt mới khi hợp đồng không còn APPROVED (spec, biên). Người nộp không tự duyệt (FR-012).
 */
@Service
public class OrderService {

    /** Bộ lọc danh sách (contracts/openapi: status, contractId, partnerId, direction, orderDateFrom/To). */
    public record OrderFilter(OrderStatus status, UUID contractId, UUID branchId, UUID partnerId,
            Direction direction, LocalDate orderDateFrom, LocalDate orderDateTo) {
    }

    private final TradeOrderRepository orders;
    private final ContractRepository contracts;
    private final RefProductRepository products;
    private final ApprovalPolicy policy;
    private final TradeEventPublisher events;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public OrderService(TradeOrderRepository orders, ContractRepository contracts, RefProductRepository products,
            ApprovalPolicy policy, TradeEventPublisher events, JdbcTemplate jdbc, Clock clock) {
        this.orders = orders;
        this.contracts = contracts;
        this.products = products;
        this.policy = policy;
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public CursorPage<OrderView> list(AccessContext ctx, OrderFilter f, String cursor, int limit) {
        Specification<TradeOrder> spec = ScopeSpecifications.<TradeOrder>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(f.branchId()))
                .and(CursorSupport.afterCursor(cursor));
        if (f.status() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("status"), f.status()));
        }
        if (f.contractId() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("contractId"), f.contractId()));
        }
        if (f.partnerId() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("partnerId"), f.partnerId()));
        }
        if (f.direction() != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("direction"), f.direction()));
        }
        if (f.orderDateFrom() != null) {
            spec = spec.and((root, q, cb) -> cb.greaterThanOrEqualTo(root.get("orderDate"), f.orderDateFrom()));
        }
        if (f.orderDateTo() != null) {
            spec = spec.and((root, q, cb) -> cb.lessThanOrEqualTo(root.get("orderDate"), f.orderDateTo()));
        }
        var page = CursorSupport.page(orders, spec, limit);
        return new CursorPage<>(page.items().stream().map(this::view).toList(), page.nextCursor());
    }

    @Transactional(readOnly = true)
    public OrderView get(AccessContext ctx, UUID id) {
        return view(findScoped(ctx, id));
    }

    @Transactional
    @Audited(action = "order.create", entityType = "Order")
    public OrderView create(AccessContext ctx, UUID id, OrderWrite cmd) {
        Contract contract = findContract(ctx, cmd.contractId());
        requireUsableContract(contract);
        TradeOrder order = new TradeOrder(id, nextNo(), contract.getId(), contract.getPartnerId(),
                contract.getBranchId(), contract.getDirection(), contract.getCurrency(), cmd.orderDate());
        applyLines(order, cmd.lines(), contract.getCurrency());
        order.markOrigin(cmd.origin());
        orders.saveAndFlush(order);
        events.publish("order.created", "Order", order.getId(), Map.of(
                "orderId", order.getId().toString(),
                "no", order.getNo(),
                "contractId", order.getContractId().toString(),
                "partnerId", order.getPartnerId().toString(),
                "branchId", order.getBranchId().toString(),
                "currency", order.getCurrency(),
                "direction", order.getDirection().name(),
                "totalAmount", money(order.getTotalAmount(), order.getCurrency())));
        return view(order);
    }

    @Transactional
    @Audited(action = "order.update", entityType = "Order")
    public OrderView update(AccessContext ctx, UUID id, long expectedVersion, OrderWrite cmd) {
        TradeOrder order = findScoped(ctx, id);
        checkVersion(order, expectedVersion);
        OrderStatus next = OrderStateMachine.afterEdit(order.getStatus());
        if (!order.getContractId().equals(cmd.contractId())) {
            throw invalid("contractId", "Không đổi hợp đồng của đơn hàng đã lập");
        }
        Contract contract = findContract(ctx, cmd.contractId());
        requireUsableContract(contract);
        order.updateDate(cmd.orderDate());
        // Gỡ dòng cũ trước, rồi mới thêm dòng mới: unique (order_id, line_no) không cho hai thế hệ dòng cùng tồn tại.
        order.replaceLines(List.of(), BigDecimal.ZERO);
        orders.saveAndFlush(order);
        applyLines(order, cmd.lines(), contract.getCurrency());
        order.changeStatus(next);
        orders.saveAndFlush(order);
        return view(order);
    }

    @Transactional
    @Audited(action = "order.submit", entityType = "Order")
    public OrderView submit(AccessContext ctx, UUID id, long expectedVersion) {
        TradeOrder order = findScoped(ctx, id);
        checkVersion(order, expectedVersion);
        order.changeStatus(OrderStateMachine.submit(order.getStatus()));
        order.markSubmittedBy(ctx.userId());
        orders.saveAndFlush(order);
        events.publish("order.submitted", "Order", order.getId(), Map.of(
                "orderId", order.getId().toString(),
                "no", order.getNo(),
                "partnerId", order.getPartnerId().toString(),
                "branchId", order.getBranchId().toString(),
                "currency", order.getCurrency(),
                "totalAmount", money(order.getTotalAmount(), order.getCurrency())));
        return view(order);
    }

    @Transactional
    @Audited(action = "order.approve", entityType = "Order")
    public OrderView approve(AccessContext ctx, UUID id, long expectedVersion) {
        TradeOrder order = findScoped(ctx, id);
        checkVersion(order, expectedVersion);
        OrderStatus next = OrderStateMachine.approve(order.getStatus());
        Contract contract = findContract(ctx, order.getContractId());
        if (contract.getStatus() != ContractStatus.APPROVED || !isEffective(contract)) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Hợp đồng không còn được duyệt hoặc hết hiệu lực, không duyệt đơn mới");
        }
        policy.enforceApprover(ctx, order.getSubmittedBy(), null);
        order.changeStatus(next);
        order.markApprovedBy(ctx.userId());
        orders.saveAndFlush(order);
        events.publish("order.approved", "Order", order.getId(), approvedPayload(order, contract));
        return view(order);
    }

    /**
     * AI tự duyệt đơn đã qua kiểm tra điều kiện (xem {@code AiAutoApprovalService}). Không có người dùng trong
     * ngữ cảnh nên không dùng {@code @Audited}; quyết định được ghi ở {@code ai_approval_log}. Người gọi phải đã
     * khóa đơn và xác nhận mọi điều kiện. Phát cả {@code order.approved} (để logistics, finance xử lý như thường) và
     * {@code order.auto_approved} (để thông báo cho quản lý).
     */
    @Transactional
    public void approveByAi(TradeOrder order, UUID aiApproverId) {
        OrderStatus next = OrderStateMachine.approve(order.getStatus());
        if (aiApproverId.equals(order.getSubmittedBy())) {
            throw new ApiException(ErrorCode.SELF_APPROVAL_FORBIDDEN, "AI không được duyệt đơn do chính AI nộp");
        }
        Contract contract = contracts.findById(order.getContractId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy hợp đồng"));
        order.changeStatus(next);
        order.markApprovedByAi(aiApproverId);
        orders.saveAndFlush(order);
        events.publish("order.approved", "Order", order.getId(), approvedPayload(order, contract));
        events.publish("order.auto_approved", "Order", order.getId(), Map.of(
                "orderId", order.getId().toString(),
                "no", order.getNo(),
                "partnerId", order.getPartnerId().toString(),
                "branchId", order.getBranchId().toString(),
                "currency", order.getCurrency(),
                "totalAmount", money(order.getTotalAmount(), order.getCurrency())));
    }

    @Transactional
    @Audited(action = "order.reject", entityType = "Order")
    public OrderView reject(AccessContext ctx, UUID id, long expectedVersion, String reason) {
        TradeOrder order = findScoped(ctx, id);
        checkVersion(order, expectedVersion);
        order.changeStatus(OrderStateMachine.reject(order.getStatus()));
        policy.enforceApprover(ctx, order.getSubmittedBy(), null);
        order.rejectWith(reason);
        orders.saveAndFlush(order);
        return view(order);
    }

    @Transactional
    @Audited(action = "order.cancel", entityType = "Order")
    public OrderView cancel(AccessContext ctx, UUID id, long expectedVersion, String reason) {
        TradeOrder order = findScoped(ctx, id);
        checkVersion(order, expectedVersion);
        order.changeStatus(OrderStateMachine.cancel(order.getStatus()));
        order.cancelWith(reason);
        orders.saveAndFlush(order);
        events.publish("order.cancelled", "Order", order.getId(), Map.of(
                "orderId", order.getId().toString(),
                "reason", reason == null ? "" : reason));
        return view(order);
    }

    /**
     * Đối tác xác nhận đơn hoặc yêu cầu sửa. Chỉ realm đối tác; đơn của đối tác khác là 404. Dòng đơn được khóa sau
     * khi kiểm phạm vi, nên hai phản hồi đồng thời được xét lần lượt và phản hồi sau CONFIRMED luôn bị 409.
     */
    @Transactional
    @Audited(action = "order.partner_confirm", entityType = "Order")
    public OrderView confirmByPartner(AccessContext ctx, UUID id, PartnerDecision decision, String rawNote) {
        if (ctx.realm() != Realm.PARTNER) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Chỉ đối tác được xác nhận đơn");
        }
        Specification<TradeOrder> scoped = ScopeSpecifications.<TradeOrder>of(ctx)
                .and((root, q, cb) -> cb.equal(root.get("id"), id));
        // exists không nạp entity: lần nạp đầu tiên là lần có khóa, nên luôn thấy trạng thái mới nhất.
        if (!orders.exists(scoped)) {
            throw orderNotFound();
        }
        TradeOrder order = orders.lockById(id).orElseThrow(OrderService::orderNotFound);
        String note = rawNote == null || rawNote.isBlank() ? null : rawNote.trim();
        PartnerConfirmation next = PartnerConfirmationRules.respond(order.getStatus(),
                order.getPartnerConfirmation(), decision, note);
        order.recordPartnerResponse(next, note, Instant.now(clock));
        orders.saveAndFlush(order);
        events.publish("order.partner_responded", "Order", order.getId(), Map.of(
                "orderId", order.getId().toString(),
                "no", order.getNo(),
                "partnerId", order.getPartnerId().toString(),
                "branchId", order.getBranchId().toString(),
                "decision", decision.name(),
                "note", note == null ? "" : note));
        return view(order);
    }

    private TradeOrder findScoped(AccessContext ctx, UUID id) {
        return orders.findScopedById(id, ctx).orElseThrow(OrderService::orderNotFound);
    }

    private static ApiException orderNotFound() {
        return new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đơn hàng");
    }

    /** Hợp đồng phải nằm trong phạm vi của người dùng; ngoài phạm vi thì coi như không tồn tại (404). */
    private Contract findContract(AccessContext ctx, UUID contractId) {
        return contracts.findScopedById(contractId, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy hợp đồng"));
    }

    private void requireUsableContract(Contract contract) {
        if (contract.getStatus() != ContractStatus.APPROVED) {
            throw invalid("contractId", "Hợp đồng chưa được duyệt");
        }
        if (!isEffective(contract)) {
            throw invalid("contractId", "Hợp đồng không còn hiệu lực");
        }
    }

    private boolean isEffective(Contract contract) {
        LocalDate day = BusinessDates.today(clock);
        LocalDate from = contract.getValidFrom();
        LocalDate to = contract.getValidTo();
        return (from == null || !day.isBefore(from)) && (to == null || !day.isAfter(to));
    }

    private void applyLines(TradeOrder order, List<OrderLineWrite> lines, String currency) {
        List<OrderLine> built = new ArrayList<>();
        List<BigDecimal> totals = new ArrayList<>();
        for (int i = 0; i < lines.size(); i++) {
            OrderLineWrite line = lines.get(i);
            String field = "lines[" + i + "]";
            RefProduct product = products.findById(line.productId())
                    .filter(p -> "ACTIVE".equals(p.getStatus()))
                    .orElseThrow(() -> invalid(field + ".productId", "Sản phẩm không tồn tại hoặc không còn hoạt động"));
            BigDecimal quantity = parse(line.quantity(), field + ".quantity").setScale(4);
            BigDecimal unitPrice = parse(line.unitPrice(), field + ".unitPrice").setScale(4);
            BigDecimal lineTotal = OrderLineCalculator.lineTotal(quantity, unitPrice, currency);
            totals.add(lineTotal);
            built.add(new OrderLine(Ids.newUuidV7(), order, i + 1, product.getId(), product.getSku(),
                    product.getHsCode(), product.getUnit(), quantity, unitPrice, lineTotal));
        }
        order.replaceLines(built, OrderLineCalculator.total(totals, currency));
    }

    /** Payload của order.approved; điều khoản thanh toán chụp từ hợp đồng tại thời điểm duyệt. */
    private Map<String, Object> approvedPayload(TradeOrder order, Contract contract) {
        List<Map<String, Object>> lines = new ArrayList<>();
        for (OrderLine line : order.getLines()) {
            lines.add(Map.of(
                    "productId", line.getProductId().toString(),
                    "hsCode", line.getHsCode(),
                    "quantity", line.getQuantity().toPlainString(),
                    "lineTotal", money(line.getLineTotal(), order.getCurrency())));
        }
        return Map.of(
                "orderId", order.getId().toString(),
                "no", order.getNo(),
                "partnerId", order.getPartnerId().toString(),
                "branchId", order.getBranchId().toString(),
                "currency", order.getCurrency(),
                "direction", order.getDirection().name(),
                "totalAmount", money(order.getTotalAmount(), order.getCurrency()),
                "orderDate", order.getOrderDate().toString(),
                "lines", lines,
                "paymentTerms", PaymentTerms.payload(contract.getPaymentTerms()));
    }

    private OrderView view(TradeOrder o) {
        List<OrderLineView> lines = o.getLines().stream()
                .map(l -> new OrderLineView(l.getLineNo(), l.getProductId(), l.getProductSku(), l.getHsCode(),
                        l.getUnit(), l.getQuantity().toPlainString(), l.getUnitPrice().toPlainString(),
                        money(l.getLineTotal(), o.getCurrency())))
                .toList();
        return new OrderView(o.getId(), o.getNo(), o.getContractId(), o.getPartnerId(), o.getBranchId(),
                o.getDirection(), o.getCurrency(), o.getOrderDate(), money(o.getTotalAmount(), o.getCurrency()), o.getStatus(),
                lines, o.getPartnerConfirmation(), o.getPartnerNote(), o.getPartnerRespondedAt(), o.getVersion());
    }

    private String nextNo() {
        Long seq = jdbc.queryForObject("SELECT nextval('trade_order_no_seq')", Long.class);
        return String.format("DH-%d-%06d", Year.now(clock).getValue(), seq == null ? 0 : seq);
    }

    private static void checkVersion(TradeOrder order, long expectedVersion) {
        if (order.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
    }

    /** Tiền ra ngoài làm tròn theo số lẻ của đồng tiền (api-conventions mục 8), dù cột lưu 4 chữ số. */
    private static String money(BigDecimal amount, String currency) {
        return Money.of(amount, currency).rounded().amount().toPlainString();
    }

    private static BigDecimal parse(String raw, String field) {
        try {
            return new BigDecimal(raw);
        } catch (NumberFormatException ex) {
            throw invalid(field, "Không phải số hợp lệ");
        }
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
