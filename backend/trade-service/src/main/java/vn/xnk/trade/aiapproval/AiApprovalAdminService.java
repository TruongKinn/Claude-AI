package vn.xnk.trade.aiapproval;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.trade.aiapproval.AiApprovalDtos.BandView;
import vn.xnk.trade.aiapproval.AiApprovalDtos.BandWrite;
import vn.xnk.trade.aiapproval.AiApprovalDtos.BranchConfigView;
import vn.xnk.trade.aiapproval.AiApprovalDtos.ConfigWrite;
import vn.xnk.trade.aiapproval.AiApprovalDtos.DecisionView;
import vn.xnk.trade.aiapproval.AiApprovalDtos.Overview;
import vn.xnk.trade.aiapproval.AiApprovalStore.BandRow;
import vn.xnk.trade.aiapproval.AiApprovalStore.Config;
import vn.xnk.trade.aiapproval.AiApprovalStore.LogRow;
import vn.xnk.trade.order.ApprovalMode;
import vn.xnk.trade.order.OrderDtos.OrderView;
import vn.xnk.trade.order.OrderService;
import vn.xnk.trade.order.OrderStatus;
import vn.xnk.trade.order.TradeOrder;
import vn.xnk.trade.order.TradeOrderRepository;
import vn.xnk.trade.ref.RefProductRepository;

/**
 * Màn hình quản lý của AI tự duyệt: xem quyết định, bật/tắt theo chi nhánh, khung giá, hủy duyệt. Quyền kiểm ở
 * controller; ở đây kiểm phạm vi chi nhánh theo {@link AccessContext}. Phạm vi nằm ngoài thì coi như không tồn tại.
 */
@Service
public class AiApprovalAdminService {

    private static final Set<String> OUTCOMES = Set.of("APPROVED", "SKIPPED", "REVOKED");

    private final AiApprovalStore store;
    private final AiApprovalSettings settings;
    private final OrderService orderService;
    private final TradeOrderRepository orders;
    private final RefProductRepository products;
    private final ObjectMapper json;
    private final Clock clock;

    public AiApprovalAdminService(AiApprovalStore store, AiApprovalSettings settings, OrderService orderService,
            TradeOrderRepository orders, RefProductRepository products, ObjectMapper json, Clock clock) {
        this.store = store;
        this.settings = settings;
        this.orderService = orderService;
        this.orders = orders;
        this.products = products;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Overview overview(AccessContext ctx) {
        Instant dayStart = BusinessDates.today(clock).atStartOfDay(BusinessDates.ZONE).toInstant();
        List<Config> stored = store.configs(ctx.branchIds());
        List<BranchConfigView> views = new ArrayList<>();
        for (UUID branch : ctx.branchIds().stream().sorted().toList()) {
            Config c = stored.stream().filter(x -> x.branchId().equals(branch)).findFirst().orElse(null);
            views.add(new BranchConfigView(branch, c != null && c.enabled(),
                    c == null || c.maxOrderAmount() == null ? null : c.maxOrderAmount().toPlainString(),
                    c == null ? 20 : c.dailyCap(), store.approvedSince(branch, dayStart),
                    c == null ? null : c.updatedAt(), c == null ? null : c.updatedBy()));
        }
        return new Overview(settings.enabled(), views);
    }

    @Transactional(readOnly = true)
    public CursorPage<DecisionView> decisions(AccessContext ctx, String outcome, String cursor, int limit) {
        if (outcome != null && !OUTCOMES.contains(outcome)) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "outcome không hợp lệ");
        }
        UUID before = null;
        if (cursor != null && !cursor.isBlank()) {
            try {
                before = UUID.fromString(cursor);
            } catch (IllegalArgumentException ex) {
                throw new ApiException(ErrorCode.BAD_REQUEST, "cursor không hợp lệ");
            }
        }
        List<LogRow> rows = store.listLog(ctx.branchIds(), outcome, before, limit + 1);
        return CursorPage.of(rows.stream().map(this::view).toList(), limit, d -> d.id().toString());
    }

    @Transactional
    @Audited(action = "ai_approval.config.update", entityType = "AiApprovalConfig")
    public BranchConfigView updateConfig(AccessContext ctx, UUID branchId, ConfigWrite cmd, String by) {
        if (!ctx.branchIds().contains(branchId)) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy chi nhánh");
        }
        BigDecimal max = cmd.maxOrderAmount() == null ? null : new BigDecimal(cmd.maxOrderAmount());
        if (max != null && max.signum() <= 0) {
            throw invalid("maxOrderAmount", "Trần tiền phải lớn hơn 0");
        }
        store.upsertConfig(branchId, cmd.enabled(), max, cmd.dailyCap(), by);
        return overview(ctx).branches().stream().filter(b -> b.branchId().equals(branchId)).findFirst().orElseThrow();
    }

    @Transactional(readOnly = true)
    public CursorPage<BandView> bands(String cursor, int limit) {
        UUID afterProduct = null;
        String afterCurrency = null;
        if (cursor != null && !cursor.isBlank()) {
            String[] parts = cursor.split("\\|");
            try {
                afterProduct = UUID.fromString(parts[0]);
                afterCurrency = parts[1];
            } catch (IllegalArgumentException | ArrayIndexOutOfBoundsException ex) {
                throw new ApiException(ErrorCode.BAD_REQUEST, "cursor không hợp lệ");
            }
        }
        List<BandRow> rows = store.listBands(afterProduct, afterCurrency, limit + 1);
        return CursorPage.of(rows.stream().map(AiApprovalAdminService::view).toList(), limit,
                b -> b.productId() + "|" + b.currency());
    }

    @Transactional
    @Audited(action = "ai_approval.price_band.upsert", entityType = "ProductPriceBand")
    public BandView upsertBand(AccessContext ctx, UUID productId, BandWrite cmd, String by) {
        BigDecimal min = new BigDecimal(cmd.minPrice());
        BigDecimal max = new BigDecimal(cmd.maxPrice());
        if (max.compareTo(min) < 0) {
            throw invalid("maxPrice", "Giá tối đa phải không nhỏ hơn giá tối thiểu");
        }
        if (!products.existsById(productId)) {
            throw invalid("productId", "Sản phẩm không tồn tại");
        }
        store.upsertBand(productId, cmd.currency(), min, max, by);
        return new BandView(productId, cmd.currency(), min.toPlainString(), max.toPlainString(), clock.instant(), by);
    }

    @Transactional
    @Audited(action = "ai_approval.price_band.delete", entityType = "ProductPriceBand")
    public void deleteBand(AccessContext ctx, UUID productId, String currency) {
        if (!store.deleteBand(productId, currency)) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy khung giá");
        }
    }

    /**
     * Hủy duyệt đơn do AI duyệt: chuyển bù bằng cách hủy đơn (máy trạng thái đơn không có đường quay về chờ duyệt).
     * Chỉ áp cho đơn AI duyệt còn ở APPROVED; đơn đã giao hoặc hoàn tất thì không hủy được ở đây.
     */
    @Transactional
    public OrderView revoke(AccessContext ctx, UUID orderId, long expectedVersion, String reason) {
        TradeOrder order = orders.findScopedById(orderId, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đơn hàng"));
        if (order.getApprovalMode() != ApprovalMode.AI || order.getStatus() != OrderStatus.APPROVED) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Chỉ hủy duyệt được đơn do AI duyệt và còn ở trạng thái đã duyệt");
        }
        OrderView view = orderService.cancel(ctx, orderId, expectedVersion, "Hủy duyệt AI: " + reason);
        store.insertLog(Ids.newUuidV7(), order.getId(), order.getNo(), order.getVersion(), order.getBranchId(),
                "REVOKED", "Đã hủy duyệt đơn " + order.getNo() + ": " + truncate(reason),
                "[]", ctx.userId().toString());
        return view;
    }

    private DecisionView view(LogRow r) {
        JsonNode checks = json.readTree(r.checks());
        return new DecisionView(r.id(), r.orderId(), r.orderNo(), r.branchId(), r.outcome(), r.summary(), checks,
                r.decidedBy(), r.decidedAt());
    }

    private static BandView view(BandRow r) {
        return new BandView(r.productId(), r.currency(), r.minPrice().toPlainString(), r.maxPrice().toPlainString(),
                r.updatedAt(), r.updatedBy());
    }

    private static String truncate(String s) {
        return s.length() <= 300 ? s : s.substring(0, 300);
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
