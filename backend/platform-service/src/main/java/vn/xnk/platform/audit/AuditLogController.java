package vn.xnk.platform.audit;

import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;

/**
 * {@code GET /api/platform/v1/audit-logs} (contracts/openapi/platform-service.yaml, operationId
 * {@code listAuditLogs}, quyền {@code audit:view}, phạm vi BRANCH và PARTNER). Sắp xếp mới nhất trước,
 * phân trang theo cursor.
 */
@RestController
@RequestMapping("/api/platform/v1")
public class AuditLogController {

    private static final Sort ORDER = Sort.by(Sort.Order.desc("occurredAt"), Sort.Order.desc("id"));

    private final AuditLogRepository repository;
    private final AccessContextResolver resolver;

    public AuditLogController(AuditLogRepository repository, AccessContextResolver resolver) {
        this.repository = repository;
        this.resolver = resolver;
    }

    @GetMapping("/audit-logs")
    @RequiresPermission("audit:view")
    @io.swagger.v3.oas.annotations.Operation(operationId = "listAuditLogs")
    public CursorPage<AuditLogView> listAuditLogs(
            @RequestParam(name = "limit", required = false) Integer limit,
            @RequestParam(name = "cursor", required = false) String cursor,
            @RequestParam(name = "kind", required = false) AuditPublisher.Kind kind,
            @RequestParam(name = "entityType", required = false) String entityType,
            @RequestParam(name = "entityId", required = false) UUID entityId,
            @RequestParam(name = "actorId", required = false) UUID actorId,
            @RequestParam(name = "occurredFrom", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant occurredFrom,
            @RequestParam(name = "occurredTo", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant occurredTo) {
        AccessContext ctx = resolver.current();
        int size = CursorPage.normalizeLimit(limit);

        Specification<AuditLogEntry> spec = ScopeSpecifications.<AuditLogEntry>of(ctx)
                .and(filters(kind, entityType, entityId, actorId, occurredFrom, occurredTo))
                .and(afterCursor(cursor));

        List<AuditLogEntry> fetched = repository.findBy(spec,
                q -> q.sortBy(ORDER).limit(size + 1).all());
        CursorPage<AuditLogEntry> page = CursorPage.of(fetched, size,
                e -> CursorCodec.encode(e.getOccurredAt().toString(), e.getId()));
        return new CursorPage<>(page.items().stream().map(AuditLogView::from).toList(), page.nextCursor());
    }

    private static Specification<AuditLogEntry> filters(AuditPublisher.Kind kind, String entityType, UUID entityId,
            UUID actorId, Instant occurredFrom, Instant occurredTo) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (kind != null) {
                predicates.add(cb.equal(root.get("kind"), kind));
            }
            if (entityType != null) {
                predicates.add(cb.equal(root.get("entityType"), entityType));
            }
            if (entityId != null) {
                predicates.add(cb.equal(root.get("entityId"), entityId.toString()));
            }
            if (actorId != null) {
                predicates.add(cb.equal(root.get("actorId"), actorId));
            }
            if (occurredFrom != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("occurredAt"), occurredFrom));
            }
            if (occurredTo != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("occurredAt"), occurredTo));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    /** Lấy các dòng đứng sau con trỏ theo thứ tự (occurredAt giảm dần, id giảm dần). */
    private static Specification<AuditLogEntry> afterCursor(String cursor) {
        if (cursor == null) {
            return (root, query, cb) -> cb.conjunction();
        }
        CursorCodec.Position position = CursorCodec.decode(cursor);
        Instant at;
        try {
            at = Instant.parse(position.sortValue());
        } catch (java.time.format.DateTimeParseException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Con trỏ phân trang không hợp lệ");
        }
        UUID id = position.id();
        return (root, query, cb) -> cb.or(
                cb.lessThan(root.get("occurredAt"), at),
                cb.and(cb.equal(root.get("occurredAt"), at), cb.lessThan(root.get("id"), id)));
    }

    /** Hình dạng {@code AuditLogEntry} trong contract. */
    public record AuditLogView(
            UUID id,
            Instant occurredAt,
            String kind,
            UUID actorId,
            String actorName,
            String action,
            String entityType,
            String entityId,
            UUID branchId,
            UUID partnerId,
            Map<String, Object> before,
            Map<String, Object> after,
            String traceId) {

        static AuditLogView from(AuditLogEntry e) {
            return new AuditLogView(e.getId(), e.getOccurredAt(), e.getKind().name(), e.getActorId(),
                    e.getActorName(), e.getAction(), e.getEntityType(), e.getEntityId(), e.getBranchId(),
                    e.getPartnerId(), e.getBefore(), e.getAfter(), e.getTraceId());
        }
    }
}
