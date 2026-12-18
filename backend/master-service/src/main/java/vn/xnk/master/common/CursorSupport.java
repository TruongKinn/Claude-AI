package vn.xnk.master.common;

import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;

/** Phân trang theo cursor theo khóa id (UUIDv7 tăng theo thời gian), api-conventions mục 4. */
public final class CursorSupport {

    private CursorSupport() {
    }

    /** Điều kiện id lớn hơn con trỏ; không có con trỏ thì không lọc. */
    public static <T> Specification<T> afterCursor(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return (root, query, cb) -> cb.conjunction();
        }
        UUID after = CursorCodec.decode(cursor).id();
        return (root, query, cb) -> cb.greaterThan(root.get("id"), after);
    }

    /** Lấy {@code limit + 1} bản ghi theo thứ tự id để biết còn trang sau. */
    public static <T extends vn.xnk.master.common.BaseEntity> CursorPage<T> page(
            JpaSpecificationExecutor<T> repository, Specification<T> spec, int limit) {
        var content = repository.findAll(spec, PageRequest.of(0, limit + 1, Sort.by("id"))).getContent();
        return CursorPage.of(content, limit, e -> CursorCodec.encode(e.getId().toString(), e.getId()));
    }

    /** Điều kiện không rỗng cho chuỗi tìm kiếm (không phân biệt hoa thường). */
    public static String likePattern(String q) {
        return "%" + q.trim().toLowerCase().replace("%", "\\%").replace("_", "\\_") + "%";
    }
}
