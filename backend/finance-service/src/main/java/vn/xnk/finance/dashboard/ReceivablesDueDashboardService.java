package vn.xnk.finance.dashboard;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.ledger.AccountItem;

/**
 * Công nợ còn số dư theo nhóm hạn thanh toán, tách theo loại (phải thu AR, phải trả AP) và đồng tiền. Các nhóm không
 * chồng nhau: quá hạn (hạn trước hôm nay), đến hạn trong 7 ngày (hôm nay đến hôm nay + 7), đến hạn trong 30 ngày
 * (sau mốc 7 ngày đến hôm nay + 30). Chỉ tính khoản OPEN hoặc PARTIAL có hạn thanh toán. Chỉ đọc; luôn áp
 * {@link ScopeSpecifications} của người gọi nên số liệu theo đúng chi nhánh, đối tác, đồng tiền của họ.
 */
@Service
public class ReceivablesDueDashboardService {

    public static final String OVERDUE = "OVERDUE";
    public static final String DUE_7D = "DUE_7D";
    public static final String DUE_30D = "DUE_30D";

    /** Một dòng của biểu đồ: loại, nhóm hạn, đồng tiền, số khoản và tổng số dư còn lại (đơn vị của đồng tiền đó). */
    public record DueBucket(String kind, String bucket, String currency, long count, String outstandingAmount) {
    }

    public record ReceivablesDue(Instant generatedAt, LocalDate asOf, long withoutDueDate, List<DueBucket> items) {
    }

    private static final List<String> OPEN_STATUSES = List.of(AccountItem.OPEN, AccountItem.PARTIAL);
    private static final List<String> BUCKET_ORDER = List.of(OVERDUE, DUE_7D, DUE_30D);

    private final EntityManager em;
    private final Clock clock;

    public ReceivablesDueDashboardService(EntityManager em, Clock clock) {
        this.em = em;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ReceivablesDue receivablesDue(AccessContext ctx) {
        LocalDate today = BusinessDates.today(clock);
        List<DueBucket> items = new ArrayList<>();
        // Khoảng [from, to] theo ngày hạn, hai đầu bao gồm; null là không giới hạn phía đó.
        items.addAll(query(ctx, OVERDUE, null, today.minusDays(1)));
        items.addAll(query(ctx, DUE_7D, today, today.plusDays(7)));
        items.addAll(query(ctx, DUE_30D, today.plusDays(8), today.plusDays(30)));
        items.sort(Comparator.comparing(DueBucket::kind)
                .thenComparing(b -> BUCKET_ORDER.indexOf(b.bucket()))
                .thenComparing(DueBucket::currency));
        return new ReceivablesDue(Instant.now(clock), today, countWithoutDueDate(ctx), items);
    }

    private List<DueBucket> query(AccessContext ctx, String bucket, LocalDate from, LocalDate to) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Object[]> query = cb.createQuery(Object[].class);
        Root<AccountItem> root = query.from(AccountItem.class);
        List<Predicate> where = new ArrayList<>();
        where.add(ScopeSpecifications.<AccountItem>of(ctx).toPredicate(root, query, cb));
        where.add(root.get("status").in(OPEN_STATUSES));
        where.add(cb.greaterThan(root.<BigDecimal>get("outstandingAmount"), BigDecimal.ZERO));
        where.add(cb.isNotNull(root.get("dueDate")));
        if (from != null) {
            where.add(cb.greaterThanOrEqualTo(root.<LocalDate>get("dueDate"), from));
        }
        where.add(cb.lessThanOrEqualTo(root.<LocalDate>get("dueDate"), to));
        query.multiselect(root.get("kind"), root.get("currency"), cb.count(root),
                        cb.sum(root.<BigDecimal>get("outstandingAmount")))
                .where(where.toArray(Predicate[]::new))
                .groupBy(root.get("kind"), root.get("currency"));
        List<DueBucket> result = new ArrayList<>();
        for (Object[] row : em.createQuery(query).getResultList()) {
            result.add(new DueBucket((String) row[0], bucket, String.valueOf(row[1]).trim(),
                    ((Number) row[2]).longValue(), ((BigDecimal) row[3]).setScale(4, java.math.RoundingMode.HALF_UP).toPlainString()));
        }
        return result;
    }

    /** Khoản còn số dư nhưng chưa có hạn thanh toán: không xếp được vào nhóm nào, báo riêng để người xem biết. */
    private long countWithoutDueDate(AccessContext ctx) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Long> query = cb.createQuery(Long.class);
        Root<AccountItem> root = query.from(AccountItem.class);
        query.select(cb.count(root)).where(
                ScopeSpecifications.<AccountItem>of(ctx).toPredicate(root, query, cb),
                root.get("status").in(OPEN_STATUSES),
                cb.greaterThan(root.<BigDecimal>get("outstandingAmount"), BigDecimal.ZERO),
                cb.isNull(root.get("dueDate")));
        return em.createQuery(query).getSingleResult();
    }
}
