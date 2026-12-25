package vn.xnk.common.security;

import jakarta.persistence.criteria.Predicate;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

/**
 * Điều kiện lọc theo phạm vi (R8, permissions.md mục 4).
 *
 * <ul>
 *   <li>Khác loại phạm vi kết hợp bằng AND; cùng loại kết hợp bằng OR.</li>
 *   <li>Nhân viên nội bộ thiếu phạm vi chi nhánh bị từ chối (mặc định từ chối).</li>
 *   <li>Đối tác bắt buộc có phạm vi đối tác; không áp phạm vi chi nhánh cho đối tác vì
 *       đơn của đối tác vẫn mang chi nhánh xử lý.</li>
 *   <li>Đồng tiền rỗng nghĩa là không lọc.</li>
 * </ul>
 */
public final class ScopeSpecifications {

    static final String BRANCH = "branchId";
    static final String PARTNER = "partnerId";
    static final String CURRENCY = "currency";

    private ScopeSpecifications() {
    }

    /** Quy tắc thuần (không cần JPA) dùng cho test và cho việc lọc trong bộ nhớ. */
    public static boolean allows(AccessContext ctx, UUID branchId, UUID partnerId, String currency) {
        if (isDenyAll(ctx)) {
            return false;
        }
        if (ctx.realm() == Realm.INTERNAL && !ctx.branchIds().contains(branchId)) {
            return false;
        }
        if (!ctx.partnerIds().isEmpty() && !ctx.partnerIds().contains(partnerId)) {
            return false;
        }
        return ctx.currencies().isEmpty() || ctx.currencies().contains(currency);
    }

    /** Không có phạm vi nào để lọc theo mà vẫn phải từ chối: thiếu chi nhánh (nội bộ) hoặc thiếu đối tác (đối tác). */
    public static boolean isDenyAll(AccessContext ctx) {
        if (ctx.realm() == Realm.INTERNAL) {
            return ctx.branchIds().isEmpty();
        }
        return ctx.partnerIds().isEmpty();
    }

    /**
     * Bộ lọc chi nhánh đang làm việc (US1 tình huống 3). Luôn kết hợp AND với {@link #of}: chỉ thu hẹp phạm vi,
     * chi nhánh ngoài phạm vi cho kết quả rỗng. Null nghĩa là mọi chi nhánh trong phạm vi.
     */
    public static <T> Specification<T> narrowToBranch(UUID branchId) {
        return (root, query, cb) -> branchId == null ? cb.conjunction() : cb.equal(root.get(BRANCH), branchId);
    }

    /**
     * Specification áp lên entity có các thuộc tính {@code branchId}, {@code partnerId}, {@code currency}.
     * Thuộc tính không có trong entity thì bỏ qua loại phạm vi đó.
     */
    public static <T> Specification<T> of(AccessContext ctx) {
        return (root, query, cb) -> {
            Set<String> attributes = root.getModel().getAttributes().stream()
                    .map(a -> a.getName())
                    .collect(java.util.stream.Collectors.toSet());
            boolean hasBranch = attributes.contains(BRANCH);
            boolean hasPartner = attributes.contains(PARTNER);
            boolean hasCurrency = attributes.contains(CURRENCY);

            if ((hasBranch && ctx.realm() == Realm.INTERNAL && ctx.branchIds().isEmpty())
                    || (hasPartner && ctx.realm() == Realm.PARTNER && ctx.partnerIds().isEmpty())) {
                return cb.disjunction();
            }
            java.util.List<Predicate> predicates = new java.util.ArrayList<>();
            if (hasBranch && ctx.realm() == Realm.INTERNAL) {
                predicates.add(root.get(BRANCH).in(ctx.branchIds()));
            }
            if (hasPartner && !ctx.partnerIds().isEmpty()) {
                predicates.add(root.get(PARTNER).in(ctx.partnerIds()));
            }
            if (hasCurrency && !ctx.currencies().isEmpty()) {
                predicates.add(root.get(CURRENCY).in(ctx.currencies()));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
