package vn.xnk.common.web;

import java.util.List;

/**
 * Trang kết quả theo cursor: {@code { "items": [...], "nextCursor": "..." | null }}.
 * {@code limit} tối đa 200, mặc định 50.
 */
public record CursorPage<T>(List<T> items, String nextCursor) {

    public static final int DEFAULT_LIMIT = 50;
    public static final int MAX_LIMIT = 200;

    public static int normalizeLimit(Integer requested) {
        if (requested == null) {
            return DEFAULT_LIMIT;
        }
        if (requested < 1 || requested > MAX_LIMIT) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "limit phải nằm trong khoảng 1 đến " + MAX_LIMIT);
        }
        return requested;
    }

    /** Lấy {@code limit + 1} bản ghi để biết còn trang sau hay không. */
    public static <T> CursorPage<T> of(List<T> fetchedWithExtra, int limit,
            java.util.function.Function<T, String> cursorOf) {
        if (fetchedWithExtra.size() <= limit) {
            return new CursorPage<>(fetchedWithExtra, null);
        }
        List<T> items = fetchedWithExtra.subList(0, limit);
        return new CursorPage<>(items, cursorOf.apply(items.get(items.size() - 1)));
    }
}
