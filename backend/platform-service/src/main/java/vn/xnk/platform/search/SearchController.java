package vn.xnk.platform.search;

import io.swagger.v3.oas.annotations.Operation;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.search.SearchService.SearchHit;

/** {@code GET /api/platform/v1/search} (openapi operationId {@code search}). Luôn lọc theo phạm vi người gọi. */
@RestController
@RequestMapping("/api/platform/v1")
public class SearchController {

    private final SearchService searchService;
    private final AccessContextResolver resolver;

    public SearchController(SearchService searchService, AccessContextResolver resolver) {
        this.searchService = searchService;
        this.resolver = resolver;
    }

    @GetMapping("/search")
    @RequiresPermission("report:view")
    @Operation(operationId = "search")
    public CursorPage<SearchHit> search(
            @RequestParam(name = "q") String q,
            @RequestParam(name = "types", required = false) List<String> types,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "dateFrom", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(name = "dateTo", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
            @RequestParam(name = "limit", required = false) Integer limit,
            @RequestParam(name = "cursor", required = false) String cursor) {
        String text = q == null ? "" : q.trim();
        if (text.length() < 2) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Từ khóa tìm kiếm cần ít nhất 2 ký tự");
        }
        if (types != null) {
            for (String type : types) {
                if (!SearchService.ALL_TYPES.contains(type)) {
                    throw new ApiException(ErrorCode.BAD_REQUEST, "Loại tìm kiếm không hợp lệ: " + type);
                }
            }
        }
        int size = CursorPage.normalizeLimit(limit);
        int offset = parseOffset(cursor);
        SearchService.SearchPage page = searchService.search(resolver.current(), text, types, status, dateFrom,
                dateTo, offset, size);
        return new CursorPage<>(page.items(), page.hasMore() ? String.valueOf(offset + size) : null);
    }

    private static int parseOffset(String cursor) {
        if (cursor == null) {
            return 0;
        }
        try {
            int value = Integer.parseInt(cursor);
            if (value < 0) {
                throw new NumberFormatException(cursor);
            }
            return value;
        } catch (NumberFormatException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Con trỏ phân trang không hợp lệ");
        }
    }
}
