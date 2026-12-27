package vn.xnk.finance.ledger;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.ledger.LedgerDtos.AccountAging;
import vn.xnk.finance.ledger.LedgerDtos.AgingRow;

/**
 * Tuổi nợ theo đối tác, đồng tiền và loại công nợ (thiết kế F1). Chỉ khoản OPEN hoặc PARTIAL còn số dư, trong phạm vi người
 * gọi; không cộng gộp khác đồng tiền. Số dư đã mã hóa nên gộp trong bộ nhớ, chỉ nạp các cột cần dùng.
 */
@Service
public class AccountAgingService {

    /** Nhóm tuổi nợ. Số ngày quá hạn = ngày tính − hạn; đến hạn đúng ngày tính vẫn là chưa đến hạn. */
    enum Bucket {
        NOT_DUE,
        DAYS_1_30,
        DAYS_31_60,
        DAYS_61_90,
        OVER_90,
        NO_DUE_DATE;

        static Bucket of(LocalDate dueDate, LocalDate asOf) {
            if (dueDate == null) {
                return NO_DUE_DATE;
            }
            long overdue = ChronoUnit.DAYS.between(dueDate, asOf);
            if (overdue <= 0) {
                return NOT_DUE;
            }
            if (overdue <= 30) {
                return DAYS_1_30;
            }
            if (overdue <= 60) {
                return DAYS_31_60;
            }
            return overdue <= 90 ? DAYS_61_90 : OVER_90;
        }
    }

    public record AgingFilter(String kind, UUID partnerId, String currency, UUID branchId) {
    }

    private record Key(UUID partnerId, String currency, String kind) {
    }

    private static final Comparator<Key> ORDER = Comparator.comparing(Key::partnerId)
            .thenComparing(Key::currency).thenComparing(Key::kind);

    private final EntityManager em;
    private final Clock clock;

    public AccountAgingService(EntityManager em, Clock clock) {
        this.em = em;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AccountAging aging(AccessContext ctx, AgingFilter filter) {
        LocalDate asOf = BusinessDates.today(clock);
        Map<Key, BigDecimal[]> sums = new TreeMap<>(ORDER);
        for (Object[] row : load(ctx, filter)) {
            BigDecimal outstanding = (BigDecimal) row[3];
            if (outstanding.signum() <= 0) {
                continue;
            }
            BigDecimal[] buckets = sums.computeIfAbsent(new Key((UUID) row[0], (String) row[1], (String) row[2]), k -> {
                BigDecimal[] zero = new BigDecimal[Bucket.values().length];
                Arrays.fill(zero, BigDecimal.ZERO);
                return zero;
            });
            int bucket = Bucket.of((LocalDate) row[4], asOf).ordinal();
            buckets[bucket] = buckets[bucket].add(outstanding);
        }
        return new AccountAging(asOf, sums.entrySet().stream().map(e -> row(e.getKey(), e.getValue())).toList());
    }

    private List<Object[]> load(AccessContext ctx, AgingFilter filter) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Object[]> query = cb.createQuery(Object[].class);
        Root<AccountItem> root = query.from(AccountItem.class);
        List<Predicate> where = new ArrayList<>();
        where.add(ScopeSpecifications.<AccountItem>of(ctx).toPredicate(root, query, cb));
        where.add(root.get("status").in(AccountItem.OPEN, AccountItem.PARTIAL));
        narrow(where, cb, root, "kind", filter.kind());
        narrow(where, cb, root, "partnerId", filter.partnerId());
        narrow(where, cb, root, "currency", filter.currency());
        narrow(where, cb, root, "branchId", filter.branchId());
        query.multiselect(root.get("partnerId"), root.get("currency"), root.get("kind"), root.get("outstandingAmount"),
                root.get("dueDate")).where(where.toArray(Predicate[]::new));
        return em.createQuery(query).getResultList();
    }

    private static void narrow(List<Predicate> where, CriteriaBuilder cb, Root<AccountItem> root, String attribute,
            Object value) {
        if (value != null) {
            where.add(cb.equal(root.get(attribute), value));
        }
    }

    private static AgingRow row(Key key, BigDecimal[] b) {
        BigDecimal total = Arrays.stream(b).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new AgingRow(key.partnerId(), key.currency(), key.kind(),
                text(b[Bucket.NOT_DUE.ordinal()]), text(b[Bucket.DAYS_1_30.ordinal()]),
                text(b[Bucket.DAYS_31_60.ordinal()]), text(b[Bucket.DAYS_61_90.ordinal()]),
                text(b[Bucket.OVER_90.ordinal()]), text(b[Bucket.NO_DUE_DATE.ordinal()]), text(total));
    }

    private static String text(BigDecimal value) {
        return value.setScale(4, RoundingMode.HALF_UP).toPlainString();
    }
}
