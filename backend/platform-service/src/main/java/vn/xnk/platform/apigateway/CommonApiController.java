package vn.xnk.platform.apigateway;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import tools.jackson.databind.ObjectMapper;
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
    private final ApiSecrets secrets;
    private final ObjectMapper json;

    public CommonApiController(ApiGatewayRepository repository, DynamicApiService dynamic, ApiSecrets secrets,
            ObjectMapper json) {
        this.repository = repository;
        this.dynamic = dynamic;
        this.secrets = secrets;
        this.json = json;
    }

    /** Điều kiện tìm kiếm của một lần gọi: phân trang và các tham số :ten trong SQL. */
    public record CallRequest(Integer page, Integer size, Map<String, Object> params) {
    }

    /**
     * API động duy nhất cho mọi cấu hình: {@code POST /api/common/v1/{id}} với id là UUID của cấu hình.
     * Mọi điều kiện tìm kiếm nằm trong body JSON, giá trị thiếu được truyền vào SQL là null.
     */
    @PostMapping("/{id}")
    public Map<String, Object> call(@PathVariable UUID id, @RequestBody(required = false) CallRequest request) {
        var api = repository.endpointById(id).filter(e -> e.custom())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "API không tồn tại"));
        CallRequest req = request == null ? new CallRequest(null, null, null) : request;
        var result = dynamic.run(api.sqlData(), api.sqlCount(), toStrings(req.params()),
                req.page() == null ? 0 : req.page(), req.size() == null ? DynamicApiService.DEFAULT_SIZE : req.size(),
                api.decryptColumns());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("data", result.data());
        body.put("page", result.page());
        body.put("size", result.size());
        body.put("total", result.total());
        return api.encryptionClientId() == null ? body : encrypted(api.encryptionClientId(), body);
    }

    /** Mã hóa toàn bộ nội dung phản hồi bằng khóa của client được chọn cho API này. */
    private Map<String, Object> encrypted(java.util.UUID clientId, Map<String, Object> body) {
        var client = repository.clientById(clientId).filter(ApiGatewayRepository.ClientRow::enabled)
                .filter(cl -> cl.keyEnc() != null)
                .orElseThrow(() -> new ApiException(ErrorCode.ACCESS_DENIED, "Khóa mã hóa của API đã tắt hoặc chưa có"));
        String payload = ApiSecrets.encryptPayload(secrets.reveal(client.keyEnc()), json.writeValueAsBytes(body));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("encrypted", true);
        out.put("algorithm", "AES-256-GCM");
        out.put("keyCode", client.code());
        out.put("payload", payload);
        return out;
    }

    static Map<String, String> toStrings(Map<String, Object> params) {
        Map<String, String> out = new LinkedHashMap<>();
        if (params == null) {
            return out;
        }
        params.forEach((k, v) -> {
            if (v == null) {
                return;
            }
            if (v instanceof Map<?, ?> || v instanceof Iterable<?>) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR, "Tham số " + k + " phải là giá trị đơn (chuỗi, số, true/false)");
            }
            String s = String.valueOf(v);
            out.put(k, s.isEmpty() ? null : s);
        });
        return out;
    }

    @GetMapping("/ping")
    public Map<String, Object> ping() {
        return Map.of("status", "ok", "time", Instant.now().toString());
    }
}
