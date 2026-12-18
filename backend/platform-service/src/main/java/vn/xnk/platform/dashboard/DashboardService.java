package vn.xnk.platform.dashboard;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.platform.search.SearchDocument;

/**
 * Số liệu bảng điều khiển theo vai trò (FR-029). Đếm theo trạng thái trên {@code search_document} và luôn áp
 * {@link ScopeSpecifications} của người gọi, nên số liệu không vượt quá phạm vi của họ.
 * Vai trò suy ra từ permission (permissions.md mục 2).
 */
@Service
public class DashboardService {

    public record Counter(String key, long value) {
    }

    public record DashboardSummary(String role, Instant generatedAt, List<Counter> counters, List<Object> series) {
    }

    private final EntityManager em;

    public DashboardService(EntityManager em) {
        this.em = em;
    }

    @Transactional(readOnly = true)
    public DashboardSummary summary(AccessContext ctx) {
        List<Counter> counters = new ArrayList<>();
        if (ctx.hasPermission("order:read")) {
            counters.addAll(countByStatus(ctx, "order", "orders"));
        }
        if (ctx.hasPermission("document:read")) {
            counters.addAll(countByStatus(ctx, "document", "documents"));
        }
        return new DashboardSummary(roleOf(ctx), Instant.now(), counters, List.of());
    }

    private List<Counter> countByStatus(AccessContext ctx, String docType, String prefix) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Object[]> query = cb.createQuery(Object[].class);
        Root<SearchDocument> root = query.from(SearchDocument.class);
        Predicate scope = ScopeSpecifications.<SearchDocument>of(ctx).toPredicate(root, query, cb);
        Predicate type = cb.equal(root.get("docType"), docType);
        query.multiselect(root.get("status"), cb.count(root))
                .where(cb.and(scope, type, cb.isNotNull(root.get("status"))))
                .groupBy(root.get("status"));
        List<Counter> result = new ArrayList<>();
        for (Object[] row : em.createQuery(query).getResultList()) {
            String status = String.valueOf(row[0]).toLowerCase();
            result.add(new Counter(prefix + "." + status, ((Number) row[1]).longValue()));
        }
        return result;
    }

    static String roleOf(AccessContext ctx) {
        if (ctx.realm() == Realm.PARTNER) {
            return "DOI_TAC";
        }
        if (ctx.hasPermission("order:approve") || ctx.hasPermission("contract:approve")) {
            return "GIAM_DOC_XNK";
        }
        if (ctx.hasPermission("payment:record")) {
            return "KE_TOAN";
        }
        if (ctx.hasPermission("shipment:manage")) {
            return "LOGISTICS";
        }
        if (ctx.hasPermission("document:create")) {
            return "NV_CHUNG_TU";
        }
        if (ctx.hasPermission("order:create")) {
            return "NV_KINH_DOANH";
        }
        if (ctx.hasPermission("stock:move")) {
            return "THU_KHO";
        }
        return "HAI_QUAN_XEM";
    }
}
