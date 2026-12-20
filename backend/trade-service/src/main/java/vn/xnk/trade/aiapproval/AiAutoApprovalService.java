package vn.xnk.trade.aiapproval;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.util.Ids;
import vn.xnk.trade.aiapproval.AiApprovalStore.Config;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Band;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Check;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Facts;
import vn.xnk.trade.aiapproval.AutoApprovalEvaluator.Line;
import vn.xnk.trade.contract.ApprovalPolicy;
import vn.xnk.trade.contract.Contract;
import vn.xnk.trade.contract.ContractRepository;
import vn.xnk.trade.order.ApprovalMode;
import vn.xnk.trade.order.OrderLine;
import vn.xnk.trade.order.OrderService;
import vn.xnk.trade.order.OrderStatus;
import vn.xnk.trade.order.TradeOrder;
import vn.xnk.trade.order.TradeOrderRepository;
import vn.xnk.trade.ref.RefPartnerRepository;
import vn.xnk.trade.ref.RefProduct;
import vn.xnk.trade.ref.RefProductRepository;

/**
 * Duyệt từng đơn bằng AI (thiết kế mục 4 và 5). Một giao dịch cho mỗi đơn: khóa dòng đơn, thu thập dữ kiện, đánh giá
 * điều kiện, rồi duyệt hoặc ghi lý do bỏ qua. Đóng khi không chắc: lỗi lấy dữ kiện làm điều kiện sai, không bao giờ
 * làm đơn được duyệt. Công tắc tổng hoặc công tắc chi nhánh tắt thì không làm gì và không ghi nhật ký.
 */
@Service
public class AiAutoApprovalService {

    public enum Result { APPROVED, SKIPPED, DISABLED, NOT_PENDING }

    public record Outcome(Result result, List<Check> checks) {
    }

    static final String DECIDER = "svc-ai-approver";
    static final Duration SKIP_RECHECK = Duration.ofMinutes(15);

    private final TradeOrderRepository orders;
    private final ContractRepository contracts;
    private final RefProductRepository products;
    private final RefPartnerRepository partners;
    private final ApprovalPolicy policy;
    private final OrderService orderService;
    private final AiApprovalStore store;
    private final AiApprovalSettings settings;
    private final ObjectMapper json;
    private final Clock clock;

    public AiAutoApprovalService(TradeOrderRepository orders, ContractRepository contracts,
            RefProductRepository products, RefPartnerRepository partners, ApprovalPolicy policy,
            OrderService orderService, AiApprovalStore store, AiApprovalSettings settings, ObjectMapper json,
            Clock clock) {
        this.orders = orders;
        this.contracts = contracts;
        this.products = products;
        this.partners = partners;
        this.policy = policy;
        this.orderService = orderService;
        this.store = store;
        this.settings = settings;
        this.json = json;
        this.clock = clock;
    }

    @Transactional
    public Outcome process(UUID orderId) {
        if (!settings.enabled()) {
            return new Outcome(Result.DISABLED, List.of());
        }
        TradeOrder order = orders.lockById(orderId).orElse(null);
        if (order == null || order.getStatus() != OrderStatus.SUBMITTED) {
            return new Outcome(Result.NOT_PENDING, List.of());
        }
        Config config = store.config(order.getBranchId()).orElse(null);
        if (config == null || !config.enabled()) {
            return new Outcome(Result.DISABLED, List.of());
        }

        List<Check> checks = AutoApprovalEvaluator.evaluate(collect(order, config));
        if (AutoApprovalEvaluator.allOk(checks)) {
            orderService.approveByAi(order, settings.approverId());
            store.insertLog(Ids.newUuidV7(), order.getId(), order.getNo(), order.getVersion(), order.getBranchId(),
                    "APPROVED", "AI đã duyệt đơn " + order.getNo(), write(checks), DECIDER);
            return new Outcome(Result.APPROVED, checks);
        }
        Instant now = clock.instant();
        if (!store.hasSkipSince(order.getId(), order.getVersion(), now.minus(SKIP_RECHECK))) {
            String failed = checks.stream().filter(c -> !c.ok()).map(Check::code).collect(Collectors.joining(", "));
            store.insertLog(Ids.newUuidV7(), order.getId(), order.getNo(), order.getVersion(), order.getBranchId(),
                    "SKIPPED", "Không tự duyệt, cần người duyệt. Điều kiện chưa đạt: " + failed, write(checks),
                    DECIDER);
        }
        return new Outcome(Result.SKIPPED, checks);
    }

    private Facts collect(TradeOrder order, Config config) {
        Instant now = clock.instant();
        LocalDate today = BusinessDates.today(clock);
        Contract contract = contracts.findById(order.getContractId()).orElse(null);

        BigDecimal committed = null;
        boolean effective = false;
        if (contract != null) {
            committed = BigDecimal.ZERO;
            for (TradeOrder other : orders.findByContractIdAndStatusIn(contract.getId(), EnumSet.of(
                    OrderStatus.APPROVED, OrderStatus.IN_FULFILLMENT, OrderStatus.COMPLETED))) {
                if (!other.getId().equals(order.getId())) {
                    committed = committed.add(other.getTotalAmount());
                }
            }
            effective = (contract.getValidFrom() == null || !today.isBefore(contract.getValidFrom()))
                    && (contract.getValidTo() == null || !today.isAfter(contract.getValidTo()));
        }

        Boolean requiresDirector;
        try {
            requiresDirector = policy.evaluateSubmission(order.getCurrency(), order.getTotalAmount(), today)
                    .requiredRole() != null;
        } catch (RuntimeException ex) {
            requiresDirector = null;
        }

        List<UUID> productIds = order.getLines().stream().map(OrderLine::getProductId).distinct().toList();
        Map<UUID, Boolean> active = new HashMap<>();
        for (RefProduct p : products.findAllById(productIds)) {
            active.put(p.getId(), "ACTIVE".equals(p.getStatus()));
        }
        Map<UUID, Band> bands = store.bandsFor(productIds, order.getCurrency());
        List<Line> lines = order.getLines().stream()
                .map(l -> new Line(l.getProductId(), l.getUnitPrice(), active.getOrDefault(l.getProductId(), false),
                        bands.get(l.getProductId())))
                .toList();

        Instant dayStart = today.atStartOfDay(BusinessDates.ZONE).toInstant();
        boolean partnerActive = partners.findById(order.getPartnerId())
                .map(p -> "ACTIVE".equals(p.getStatus())).orElse(false);
        return new Facts(order.getStatus(), order.getOrigin(), order.getSubmittedBy(), settings.approverId(),
                contract == null ? null : contract.getStatus(), effective,
                contract != null && contract.getCurrency().equals(order.getCurrency()),
                order.getTotalAmount(), contract == null ? null : contract.getTotalValue(), committed,
                requiresDirector, partnerActive,
                orders.existsByPartnerIdAndApprovalMode(order.getPartnerId(), ApprovalMode.HUMAN),
                order.getLines().size(), AiApprovalSettings.MAX_LINES, config.maxOrderAmount(),
                store.approvedSince(order.getBranchId(), dayStart.isAfter(now) ? now : dayStart), config.dailyCap(),
                lines);
    }

    private String write(List<Check> checks) {
        return json.writeValueAsString(checks);
    }
}
