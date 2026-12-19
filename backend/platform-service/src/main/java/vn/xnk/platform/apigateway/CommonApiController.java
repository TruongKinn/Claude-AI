package vn.xnk.platform.apigateway;

import java.time.Instant;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * API common mở ra bên ngoài. Chỉ những đường dẫn có dòng trong {@code platform.api_endpoint} mới tới được đây;
 * gateway chặn mọi đường dẫn khác bằng 404.
 */
@RestController
@RequestMapping("/api/common/v1")
public class CommonApiController {

    @GetMapping("/ping")
    public Map<String, Object> ping() {
        return Map.of("status", "ok", "time", Instant.now().toString());
    }
}
