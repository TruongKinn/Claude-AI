package vn.xnk.platform.apigateway;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * API common mở ra bên ngoài. Chỉ những đường dẫn có dòng trong {@code platform.api_endpoint} mới tới được đây;
 * gateway chặn mọi đường dẫn khác bằng 404.
 */
@RestController
@RequestMapping("/api/common/v1")
public class CommonApiController {

    private final ApiGatewayRepository repository;
    private final DynamicApiService dynamic;

    public CommonApiController(ApiGatewayRepository repository, DynamicApiService dynamic) {
        this.repository = repository;
        this.dynamic = dynamic;
    }

    /** API động: chạy SQL đã cấu hình. Tham số truy vấn được truyền vào các :ten trong SQL. */
    @GetMapping("/{code}")
    public Map<String, Object> call(@PathVariable String code, @RequestParam Map<String, String> query,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
        var api = repository.endpoint(code).filter(e -> e.custom())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "API không tồn tại"));
        var result = dynamic.run(api.sqlData(), api.sqlCount(), query, page, size);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("data", result.data());
        body.put("page", result.page());
        body.put("size", result.size());
        body.put("total", result.total());
        return body;
    }

    @GetMapping("/ping")
    public Map<String, Object> ping() {
        return Map.of("status", "ok", "time", Instant.now().toString());
    }
}
