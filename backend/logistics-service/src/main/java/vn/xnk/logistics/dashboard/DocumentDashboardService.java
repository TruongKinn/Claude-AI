package vn.xnk.logistics.dashboard;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.logistics.document.Document;
import vn.xnk.logistics.document.DocumentStatus;

/**
 * Số chứng từ theo trạng thái cho bảng điều khiển. Chỉ đọc; luôn áp {@link ScopeSpecifications} của người gọi
 * (chi nhánh, đối tác) nên số liệu không vượt quá phạm vi họ được xem ở danh sách chứng từ.
 */
@Service
public class DocumentDashboardService {

    public record StatusCount(DocumentStatus status, long count) {
    }

    public record DocumentsByStatus(Instant generatedAt, long total, List<StatusCount> items) {
    }

    private final EntityManager em;

    public DocumentDashboardService(EntityManager em) {
        this.em = em;
    }

    @Transactional(readOnly = true)
    public DocumentsByStatus byStatus(AccessContext ctx) {
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Object[]> query = cb.createQuery(Object[].class);
        Root<Document> root = query.from(Document.class);
        Predicate scope = ScopeSpecifications.<Document>of(ctx).toPredicate(root, query, cb);
        query.multiselect(root.get("status"), cb.count(root))
                .where(scope)
                .groupBy(root.get("status"));

        Map<DocumentStatus, Long> counts = new EnumMap<>(DocumentStatus.class);
        for (Object[] row : em.createQuery(query).getResultList()) {
            counts.put((DocumentStatus) row[0], ((Number) row[1]).longValue());
        }
        // Đủ mọi trạng thái theo thứ tự vòng đời để biểu đồ có trục ổn định giữa các lần tải.
        List<StatusCount> items = java.util.Arrays.stream(DocumentStatus.values())
                .map(s -> new StatusCount(s, counts.getOrDefault(s, 0L)))
                .toList();
        return new DocumentsByStatus(Instant.now(), items.stream().mapToLong(StatusCount::count).sum(), items);
    }
}
