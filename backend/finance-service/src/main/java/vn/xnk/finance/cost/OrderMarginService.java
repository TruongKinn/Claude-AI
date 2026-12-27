package vn.xnk.finance.cost;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Nulls;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.Money;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.finance.cost.OrderCostDtos.LandedCostLineView;
import vn.xnk.finance.cost.OrderCostDtos.LandedCostView;
import vn.xnk.finance.cost.OrderCostDtos.OrderProfitView;
import vn.xnk.finance.cost.OrderCostDtos.TaxStage;
import vn.xnk.finance.ledger.AccountItem;
import vn.xnk.finance.ledger.AccountItemRepository;
import vn.xnk.finance.ledger.CurrencyConverter;
import vn.xnk.finance.rate.ExchangeRate;
import vn.xnk.finance.rate.ExchangeRateService;
import vn.xnk.finance.rate.ExchangeRateService.RateKey;
import vn.xnk.finance.ref.RefOrder;
import vn.xnk.finance.ref.RefOrderLine;
import vn.xnk.finance.ref.RefOrderLineRepository;
import vn.xnk.finance.ref.RefOrderRepository;
import vn.xnk.finance.tax.TaxCalculation;
import vn.xnk.finance.tax.TaxCalculationRepository;
import vn.xnk.finance.tax.TaxCalculationRepository.DutyRow;

/**
 * Giá vốn đơn nhập và lãi/lỗ đơn xuất (thiết kế F3), mọi số tiền là VND. Số liệu quản trị, tính khi đọc, không lưu.
 *
 * <p>Phạm vi của người gọi kiểm trên đơn được hỏi. Riêng giá vốn bình quân tính trên mọi đơn nhập của chi nhánh, kể cả
 * đối tác hoặc đồng tiền ngoài phạm vi người gọi, vì giá vốn là của chi nhánh; các đơn nhập đó không bao giờ được trả ra.
 */
@Service
public class OrderMarginService {

    private static final String BASE = "VND";
    private static final int CHUNK = 1000;

    public record ProfitFilter(LocalDate from, LocalDate to, UUID partnerId, UUID branchId) {
    }

    private record Landed(LandedCostCalculator.Result cost, TaxStage stage) {
    }

    private record ProductKey(UUID branchId, UUID productId) {
    }

    private final EntityManager em;
    private final RefOrderRepository orders;
    private final RefOrderLineRepository orderLines;
    private final OrderCostRepository costs;
    private final TaxCalculationRepository taxes;
    private final AccountItemRepository items;
    private final ExchangeRateService rates;

    public OrderMarginService(EntityManager em, RefOrderRepository orders, RefOrderLineRepository orderLines,
            OrderCostRepository costs, TaxCalculationRepository taxes, AccountItemRepository items,
            ExchangeRateService rates) {
        this.em = em;
        this.orders = orders;
        this.orderLines = orderLines;
        this.costs = costs;
        this.taxes = taxes;
        this.items = items;
        this.rates = rates;
    }

    @Transactional(readOnly = true)
    public LandedCostView landedCost(AccessContext ctx, UUID orderId) {
        RefOrder order = requireOrder(ctx, orderId, RefOrder.IMPORT, "Chỉ đơn nhập có giá vốn");
        Landed landed = landedCosts(List.of(order)).get(orderId);
        LandedCostCalculator.Result c = landed.cost();
        return new LandedCostView(orderId, BASE, c.complete(), landed.stage(), OrderCostDtos.money(c.goodsValue()),
                OrderCostDtos.money(c.costs()), OrderCostDtos.money(c.importDuty()),
                OrderCostDtos.money(c.landedTotal()),
                c.lines().stream().map(l -> new LandedCostLineView(l.lineNo(), l.productId(),
                        l.quantity().toPlainString(), OrderCostDtos.money(l.goodsValue()),
                        OrderCostDtos.money(l.allocatedCost()), OrderCostDtos.money(l.importDuty()),
                        OrderCostDtos.money(l.landedTotal()), OrderCostDtos.money(l.landedUnitCost()))).toList());
    }

    @Transactional(readOnly = true)
    public OrderProfitView profit(AccessContext ctx, UUID orderId) {
        return profits(List.of(requireOrder(ctx, orderId, RefOrder.EXPORT, "Chỉ đơn xuất có lãi/lỗ"))).get(0);
    }

    /** Lãi/lỗ các đơn xuất chưa hủy, ngày đơn mới nhất trước; đơn không rõ ngày xếp cuối. */
    @Transactional(readOnly = true)
    public CursorPage<OrderProfitView> profits(AccessContext ctx, ProfitFilter filter, String cursor, int limit) {
        List<RefOrder> fetched = findExports(ctx, filter, cursor, limit + 1);
        CursorPage<RefOrder> page = CursorPage.of(fetched, limit, o -> CursorCodec.encode(
                o.getOrderDate() == null ? "" : o.getOrderDate().toString(), o.getId()));
        return new CursorPage<>(profits(page.items()), page.nextCursor());
    }

    private List<OrderProfitView> profits(List<RefOrder> exports) {
        Set<UUID> ids = ids(exports);
        Map<UUID, List<RefOrderLine>> lines = linesOf(ids);
        Map<UUID, BigDecimal> costSums = costsOf(ids);
        Map<UUID, List<AccountItem>> receivables = itemsOf(ids);
        Map<ProductKey, List<ProfitCalculator.ImportLot>> lots = importLots(exports, lines);

        List<OrderProfitView> result = new ArrayList<>();
        for (RefOrder order : exports) {
            List<RefOrderLine> orderLines = lines.getOrDefault(order.getId(), List.of());
            Map<UUID, List<ProfitCalculator.ImportLot>> byProduct = new HashMap<>();
            orderLines.forEach(l -> byProduct.put(l.getProductId(),
                    lots.getOrDefault(new ProductKey(order.getBranchId(), l.getProductId()), List.of())));
            BigDecimal revenue = ledgerBase(receivables.get(order.getId()), "AR");
            BigDecimal cost = costSums.getOrDefault(order.getId(), BigDecimal.ZERO);
            ProfitCalculator.Result p = ProfitCalculator.calculate(order.getOrderDate(), revenue, cost,
                    orderLines.stream().map(l -> new ProfitCalculator.SaleLine(l.getProductId(), l.getQuantity()))
                            .toList(), byProduct);
            if (order.isCancelled()) {
                p = new ProfitCalculator.Result(false, null, null, null, List.of());
            }
            result.add(new OrderProfitView(order.getId(), order.getNo(), order.getPartnerId(), order.getBranchId(),
                    order.getOrderDate(), BASE, p.complete(),
                    OrderCostDtos.money(revenue == null ? BigDecimal.ZERO : revenue),
                    OrderCostDtos.money(p.costOfGoods()), OrderCostDtos.money(cost), OrderCostDtos.money(p.profit()),
                    p.marginPercent() == null ? null : p.marginPercent().toPlainString(), p.missingCostProductIds()));
        }
        return result;
    }

    /** Các lô nhập có thể dùng làm giá vốn cho những đơn xuất này, theo (chi nhánh, sản phẩm). */
    private Map<ProductKey, List<ProfitCalculator.ImportLot>> importLots(List<RefOrder> exports,
            Map<UUID, List<RefOrderLine>> exportLines) {
        Set<UUID> products = exportLines.values().stream().flatMap(List::stream).map(RefOrderLine::getProductId)
                .collect(Collectors.toSet());
        LocalDate latest = exports.stream().map(RefOrder::getOrderDate).filter(Objects::nonNull)
                .max(LocalDate::compareTo).orElse(null);
        if (products.isEmpty() || latest == null) {
            return Map.of();
        }
        Set<UUID> branches = exports.stream().map(RefOrder::getBranchId).collect(Collectors.toSet());
        List<RefOrder> imports = orders.findImportsOfProducts(branches, products, latest);
        Map<UUID, Landed> landed = landedCosts(imports);
        Map<ProductKey, List<ProfitCalculator.ImportLot>> lots = new HashMap<>();
        for (RefOrder order : imports) {
            LandedCostCalculator.Result cost = landed.get(order.getId()).cost();
            for (LandedCostCalculator.LineResult line : cost.lines()) {
                lots.computeIfAbsent(new ProductKey(order.getBranchId(), line.productId()), k -> new ArrayList<>())
                        .add(new ProfitCalculator.ImportLot(order.getOrderDate(), line.quantity(), line.landedTotal(),
                                cost.complete()));
            }
        }
        return lots;
    }

    /** Giá vốn của nhiều đơn nhập; nạp theo lô, số truy vấn không phụ thuộc số đơn. */
    private Map<UUID, Landed> landedCosts(List<RefOrder> imports) {
        Set<UUID> ids = ids(imports);
        Map<UUID, List<RefOrderLine>> lines = linesOf(ids);
        Map<UUID, BigDecimal> costSums = costsOf(ids);
        Map<UUID, Map<UUID, DutyRow>> duties = dutiesOf(ids);
        Map<RateKey, ExchangeRate> rateOf = rates.findAll(imports.stream()
                .filter(o -> o.getOrderDate() != null && !BASE.equals(o.getCurrency()))
                .map(o -> new RateKey(o.getCurrency(), o.getOrderDate())).collect(Collectors.toSet()));

        Map<UUID, Landed> result = new HashMap<>();
        for (RefOrder order : imports) {
            BigDecimal cost = costSums.getOrDefault(order.getId(), BigDecimal.ZERO);
            Map<UUID, DutyRow> dutyByLine = duties.getOrDefault(order.getId(), Map.of());
            if (order.isCancelled()) {
                // Đơn hủy không có giá vốn; chỉ còn các khoản đã phát sinh thật, thuế ước tính không tính.
                List<DutyRow> settled = dutyByLine.values().stream()
                        .filter(d -> TaxCalculation.FINAL.equals(d.stage())).toList();
                result.put(order.getId(), new Landed(withoutLines(order, cost, settled), stageOf(settled)));
                continue;
            }
            List<RefOrderLine> orderLines = lines.getOrDefault(order.getId(), List.of());
            LandedCostCalculator.Result landed = orderLines.isEmpty()
                    ? withoutLines(order, cost, dutyByLine.values())
                    : LandedCostCalculator.calculate(orderLines.stream().map(l -> new LandedCostCalculator.LineInput(
                            l.getLineNo(), l.getProductId(), l.getQuantity(),
                            toBase(l.getLineTotal(), order, rateOf),
                            dutyByLine.containsKey(l.getId()) ? dutyByLine.get(l.getId()).baseTaxAmount() : null))
                            .toList(), cost);
            result.put(order.getId(), new Landed(landed, stageOf(dutyByLine.values())));
        }
        return result;
    }

    /** Đơn hủy, hoặc duyệt trước khi finance lưu dòng hàng: chỉ có tổng theo sổ công nợ và thuế, không suy đoán từng dòng. */
    private LandedCostCalculator.Result withoutLines(RefOrder order, BigDecimal cost,
            Collection<DutyRow> duties) {
        BigDecimal booked = ledgerBase(items.findAllByOrderId(order.getId()), "AP");
        BigDecimal goods = booked == null ? BigDecimal.ZERO : booked;
        BigDecimal duty = duties.stream().map(DutyRow::baseTaxAmount).filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new LandedCostCalculator.Result(false, goods, cost, duty, goods.add(cost).add(duty), List.of());
    }

    private static BigDecimal toBase(BigDecimal amount, RefOrder order, Map<RateKey, ExchangeRate> rateOf) {
        if (BASE.equals(order.getCurrency())) {
            return amount;
        }
        ExchangeRate rate = order.getOrderDate() == null ? null
                : rateOf.get(new RateKey(order.getCurrency(), order.getOrderDate()));
        return rate == null ? null
                : CurrencyConverter.convert(Money.of(amount, order.getCurrency()), rate).baseAmount();
    }

    private static TaxStage stageOf(Collection<DutyRow> duties) {
        if (duties.isEmpty()) {
            return TaxStage.NONE;
        }
        return duties.stream().allMatch(d -> TaxCalculation.FINAL.equals(d.stage())) ? TaxStage.FINAL
                : TaxStage.ESTIMATE;
    }

    /** Tổng VND đã ghi sổ khi mở công nợ (tỷ giá ngày đơn), bỏ khoản đã hủy; null khi không còn khoản nào hoặc thiếu quy đổi. */
    private static BigDecimal ledgerBase(List<AccountItem> orderItems, String kind) {
        List<AccountItem> matching = orderItems == null ? List.of()
                : orderItems.stream().filter(i -> kind.equals(i.getKind())
                        && !AccountItem.CANCELLED.equals(i.getStatus())).toList();
        if (matching.isEmpty() || matching.stream().anyMatch(i -> i.getBaseAmount() == null)) {
            return null;
        }
        return matching.stream().map(AccountItem::getBaseAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private Map<UUID, List<RefOrderLine>> linesOf(Set<UUID> ids) {
        return inChunks(ids, orderLines::findAllByOrderIdInOrderByOrderIdAscLineNoAsc).stream()
                .collect(Collectors.groupingBy(RefOrderLine::getOrderId));
    }

    private Map<UUID, List<AccountItem>> itemsOf(Set<UUID> ids) {
        return inChunks(ids, items::findAllByOrderIdIn).stream().collect(Collectors.groupingBy(AccountItem::getOrderId));
    }

    private Map<UUID, BigDecimal> costsOf(Set<UUID> ids) {
        Map<UUID, BigDecimal> sums = new HashMap<>();
        inChunks(ids, costs::findActiveBaseCosts)
                .forEach(c -> sums.merge(c.orderId(), c.baseAmount(), BigDecimal::add));
        return sums;
    }

    /** Thuế nhập khẩu theo đơn rồi theo dòng: bản FINAL nếu có, chưa có thì ESTIMATE. */
    private Map<UUID, Map<UUID, DutyRow>> dutiesOf(Set<UUID> ids) {
        Map<UUID, Map<UUID, DutyRow>> result = new HashMap<>();
        for (DutyRow calc : inChunks(ids, taxes::findImportDuties)) {
            result.computeIfAbsent(calc.orderId(), k -> new HashMap<>()).merge(calc.orderLineId(), calc,
                    (a, b) -> TaxCalculation.FINAL.equals(a.stage()) ? a : b);
        }
        return result;
    }

    private static <T> List<T> inChunks(Set<UUID> ids, Function<Collection<UUID>, List<T>> query) {
        List<UUID> all = List.copyOf(ids);
        List<T> result = new ArrayList<>();
        for (int i = 0; i < all.size(); i += CHUNK) {
            result.addAll(query.apply(all.subList(i, Math.min(i + CHUNK, all.size()))));
        }
        return result;
    }

    private static Set<UUID> ids(List<RefOrder> list) {
        Set<UUID> ids = new HashSet<>();
        list.forEach(o -> ids.add(o.getId()));
        return ids;
    }

    private List<RefOrder> findExports(AccessContext ctx, ProfitFilter filter, String cursor, int max) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<RefOrder> query = cb.createQuery(RefOrder.class);
        Root<RefOrder> root = query.from(RefOrder.class);
        Expression<LocalDate> date = root.get("orderDate");
        Expression<UUID> id = root.get("id");
        List<Predicate> where = new ArrayList<>();
        where.add(ScopeSpecifications.<RefOrder>of(ctx).toPredicate(root, query, cb));
        where.add(ScopeSpecifications.<RefOrder>narrowToBranch(filter.branchId()).toPredicate(root, query, cb));
        where.add(cb.equal(root.get("direction"), RefOrder.EXPORT));
        where.add(cb.notEqual(root.get("status"), RefOrder.CANCELLED));
        if (filter.partnerId() != null) {
            where.add(cb.equal(root.get("partnerId"), filter.partnerId()));
        }
        if (filter.from() != null) {
            where.add(cb.greaterThanOrEqualTo(date, filter.from()));
        }
        if (filter.to() != null) {
            where.add(cb.lessThanOrEqualTo(date, filter.to()));
        }
        if (cursor != null && !cursor.isBlank()) {
            CursorCodec.Position after = CursorCodec.decode(cursor);
            LocalDate afterDate = parseDate(after.sortValue());
            where.add(afterDate == null
                    ? cb.and(cb.isNull(date), cb.lessThan(id, after.id()))
                    : cb.or(cb.isNull(date), cb.lessThan(date, afterDate),
                            cb.and(cb.equal(date, afterDate), cb.lessThan(id, after.id()))));
        }
        query.select(root).where(where.toArray(Predicate[]::new)).orderBy(cb.desc(date, Nulls.LAST), cb.desc(id));
        return em.createQuery(query).setMaxResults(max).getResultList();
    }

    private static LocalDate parseDate(String sortValue) {
        try {
            return sortValue.isEmpty() ? null : LocalDate.parse(sortValue);
        } catch (DateTimeParseException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Con trỏ phân trang không hợp lệ");
        }
    }

    private RefOrder requireOrder(AccessContext ctx, UUID orderId, String direction, String message) {
        RefOrder order = orders.findScopedById(orderId, ctx).orElseThrow(() ->
                new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đơn hàng"));
        if (!direction.equals(order.getDirection())) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, message);
        }
        return order;
    }
}
