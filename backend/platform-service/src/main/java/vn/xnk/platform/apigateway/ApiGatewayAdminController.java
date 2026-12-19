package vn.xnk.platform.apigateway;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.apigateway.ApiGatewayRepository.ClientRow;
import vn.xnk.platform.apigateway.ApiGatewayRepository.EndpointRow;
import vn.xnk.platform.apigateway.ApiGatewayRepository.LogRow;

/** Màn quản trị API common: client, khóa, cấu hình từng API, nhật ký và xóa nhật ký theo API. */
@RestController
@RequestMapping("/api/platform/v1/admin/common-api")
public class ApiGatewayAdminController {

    private static final Pattern CLIENT_CODE = Pattern.compile("[a-z0-9][a-z0-9-]{2,63}");
    private static final Pattern OUTCOME = Pattern.compile("OK|ERROR|AUTH_FAILED|CLIENT_DISABLED|API_DISABLED|"
            + "RATE_LIMITED|NOT_FOUND");
    private static final int MAX_LOG_LIMIT = 200;

    private static final Pattern API_CODE = Pattern.compile("[a-z0-9][a-z0-9_-]{2,63}");

    private final ApiGatewayRepository repository;
    private final DynamicApiService dynamic;

    private final ApiSecrets secrets;

    public ApiGatewayAdminController(ApiGatewayRepository repository, DynamicApiService dynamic,
            ApiSecrets secrets) {
        this.dynamic = dynamic;
        this.repository = repository;
        this.secrets = secrets;
    }

    /** Client là khóa mã hóa phản hồi: {@code hasKey} cho biết đã có khóa để xem hay chưa. */
    public record ClientView(UUID id, String code, String name, boolean enabled, Instant createdAt,
            Instant rotatedAt, boolean hasKey) {
    }

    /** Khóa mã hóa vừa tạo hoặc xoay. Có thể xem lại sau bằng GET /clients/{id}/key. */
    public record CreatedClient(ClientView client, String key) {
    }

    public record CreateClientRequest(String code, String name) {
    }

    public record ClientPatch(Boolean enabled) {
    }

    public record EndpointView(String code, String method, String path, String description, boolean enabled,
            int rateLimitPerMinute, Instant updatedAt, boolean custom, String sqlData, String sqlCount,
            List<String> params, UUID id, List<String> decryptColumns, boolean hasAccessKey,
            UUID encryptionClientId, String encryptionClientCode) {
    }

    public record EndpointDef(String code, String description, String sqlData, String sqlCount,
            Integer rateLimitPerMinute, List<String> decryptColumns, UUID encryptionClientId) {
    }

    public record TestRequest(String sqlData, String sqlCount, Map<String, String> params, Integer page,
            Integer size, List<String> decryptColumns) {
    }

    public record EndpointPatch(Boolean enabled, Integer rateLimitPerMinute) {
    }

    public record LogView(long id, Instant occurredAt, String apiCode, String clientCode, String method, String path,
            int status, String outcome, int durationMs, String remoteIp) {
    }

    public record SummaryView(String apiCode, long total, long failed, Instant lastCalledAt) {
    }

    @GetMapping("/clients")
    @RequiresPermission("user:manage")
    public List<ClientView> clients() {
        return repository.clients().stream().map(ApiGatewayAdminController::view).toList();
    }

    @PostMapping("/clients")
    @RequiresPermission("user:manage")
    public CreatedClient createClient(@RequestBody CreateClientRequest request) {
        String code = request.code() == null ? "" : request.code().trim();
        String name = request.name() == null ? "" : request.name().trim();
        if (!CLIENT_CODE.matcher(code).matches()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Mã client chỉ gồm chữ thường, số và dấu gạch ngang, dài 3 đến 64 ký tự");
        }
        if (name.isEmpty() || name.length() > 255) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Tên client bắt buộc, tối đa 255 ký tự");
        }
        if (repository.clientByCode(code).isPresent()) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Mã client đã tồn tại");
        }
        String secret = ApiSecrets.newEncryptionKey();
        UUID id = Ids.newUuidV7();
        Instant now = Instant.now();
        repository.insertClient(id, code, name, CommonApiGateway.hash(secret), secrets.seal(secret), now);
        return new CreatedClient(view(repository.clientById(id).orElseThrow()), secret);
    }

    @PostMapping("/clients/{id}/rotate-key")
    @RequiresPermission("user:manage")
    public CreatedClient rotateKey(@PathVariable UUID id) {
        ClientRow client = findClient(id);
        String secret = ApiSecrets.newEncryptionKey();
        repository.rotateSecret(client.id(), CommonApiGateway.hash(secret), secrets.seal(secret), Instant.now());
        return new CreatedClient(view(findClient(id)), secret);
    }

    /** Xem lại khóa mã hóa của client (null nếu client cũ chưa có khóa: hãy xoay khóa để tạo). */
    @GetMapping("/clients/{id}/key")
    @RequiresPermission("user:manage")
    public Map<String, String> clientKey(@PathVariable UUID id) {
        ClientRow client = findClient(id);
        java.util.Map<String, String> out = new java.util.HashMap<>();
        out.put("key", secrets.reveal(client.keyEnc()));
        return out;
    }

    @PatchMapping("/clients/{id}")
    @RequiresPermission("user:manage")
    public ClientView patchClient(@PathVariable UUID id, @RequestBody ClientPatch patch) {
        ClientRow client = findClient(id);
        if (patch.enabled() != null) {
            repository.setClientEnabled(client.id(), patch.enabled());
        }
        return view(findClient(id));
    }

    @GetMapping("/endpoints")
    @RequiresPermission("user:manage")
    public List<EndpointView> endpoints() {
        return repository.endpoints().stream().map(this::view).toList();
    }

    /** Danh sách bảng và cột để chọn nhanh khi soạn SQL. */
    @GetMapping("/schema")
    @RequiresPermission("user:manage")
    public List<DynamicApiService.TableInfo> schema() {
        return dynamic.tables();
    }

    @PostMapping("/endpoints")
    @RequiresPermission("user:manage")
    public EndpointView createEndpoint(@RequestBody EndpointDef def) {
        String code = def.code() == null ? "" : def.code().trim();
        if (!API_CODE.matcher(code).matches()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Mã API gồm chữ thường, số, gạch ngang hoặc gạch dưới, 3 đến 64 ký tự");
        }
        if (repository.endpoint(code).isPresent()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Mã API đã tồn tại");
        }
        DynamicApiService.validate(def.sqlData(), "SQL dữ liệu");
        String count = DynamicApiService.clean(def.sqlCount());
        if (count != null) {
            DynamicApiService.validate(count, "SQL count");
        }
        int limit = def.rateLimitPerMinute() == null ? 60 : def.rateLimitPerMinute();
        if (limit < 1 || limit > 10000) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Giới hạn phải từ 1 đến 10000 lần/phút");
        }
        String accessKey = CommonApiGateway.newSecret();
        repository.insertCustomEndpoint(Ids.newUuidV7(), code, blankToNull(def.description()), limit,
                DynamicApiService.clean(def.sqlData()), count, DynamicApiService.cleanDecryptColumns(def.decryptColumns()),
                checkedEncryptionClient(def.encryptionClientId()), CommonApiGateway.hash(accessKey),
                secrets.seal(accessKey), Instant.now());
        return view(repository.endpoint(code).orElseThrow());
    }

    @PutMapping("/endpoints/{code}")
    @RequiresPermission("user:manage")
    public EndpointView updateEndpointDef(@PathVariable String code, @RequestBody EndpointDef def) {
        EndpointRow current = repository.endpoint(code)
                .filter(EndpointRow::custom)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy API động"));
        DynamicApiService.validate(def.sqlData(), "SQL dữ liệu");
        String count = DynamicApiService.clean(def.sqlCount());
        if (count != null) {
            DynamicApiService.validate(count, "SQL count");
        }
        repository.updateCustomEndpoint(current.code(), blankToNull(def.description()),
                DynamicApiService.clean(def.sqlData()), count, DynamicApiService.cleanDecryptColumns(def.decryptColumns()),
                checkedEncryptionClient(def.encryptionClientId()), Instant.now());
        return view(repository.endpoint(code).orElseThrow());
    }

    /** Xem khóa truy cập của API (null nếu chưa cấp). */
    @GetMapping("/endpoints/{code}/access-key")
    @RequiresPermission("user:manage")
    public Map<String, String> accessKey(@PathVariable String code) {
        EndpointRow api = repository.endpoint(code)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy API"));
        java.util.Map<String, String> out = new java.util.HashMap<>();
        out.put("accessKey", secrets.reveal(api.accessKeyEnc()));
        return out;
    }

    /** Cấp khóa truy cập mới cho API (lần đầu hoặc xoay khóa). Khóa cũ hết hiệu lực ngay. */
    @PostMapping("/endpoints/{code}/access-key")
    @RequiresPermission("user:manage")
    public Map<String, String> rotateAccessKey(@PathVariable String code) {
        EndpointRow api = repository.endpoint(code)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy API"));
        String accessKey = CommonApiGateway.newSecret();
        repository.setAccessKey(api.code(), CommonApiGateway.hash(accessKey), secrets.seal(accessKey), Instant.now());
        return Map.of("accessKey", accessKey);
    }

    private UUID checkedEncryptionClient(UUID clientId) {
        if (clientId != null && repository.clientById(clientId).isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Khóa mã hóa không tồn tại");
        }
        return clientId;
    }

    @DeleteMapping("/endpoints/{code}")
    @RequiresPermission("user:manage")
    public Map<String, Integer> deleteEndpoint(@PathVariable String code) {
        int n = repository.deleteCustomEndpoint(code);
        if (n == 0) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy API động (API cố định không xóa được)");
        }
        return Map.of("deleted", n);
    }

    /** Chạy thử SQL chưa lưu để xem kết quả và JSON trả ra. */
    @PostMapping("/endpoints/test")
    @RequiresPermission("user:manage")
    public Map<String, Object> test(@RequestBody TestRequest req) {
        DynamicApiService.validate(req.sqlData(), "SQL dữ liệu");
        String count = DynamicApiService.clean(req.sqlCount());
        if (count != null) {
            DynamicApiService.validate(count, "SQL count");
        }
        var r = dynamic.run(DynamicApiService.clean(req.sqlData()), count,
                req.params() == null ? Map.of() : req.params(), req.page() == null ? 0 : req.page(),
                req.size() == null ? 10 : req.size(), DynamicApiService.cleanDecryptColumns(req.decryptColumns()));
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("data", r.data());
        body.put("page", r.page());
        body.put("size", r.size());
        body.put("total", r.total());
        body.put("stillEncrypted", r.stillEncrypted());
        return body;
    }

    @PatchMapping("/endpoints/{code}")
    @RequiresPermission("user:manage")
    public EndpointView patchEndpoint(@PathVariable String code, @RequestBody EndpointPatch patch) {
        EndpointRow current = repository.endpoint(code)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy API"));
        boolean enabled = patch.enabled() != null ? patch.enabled() : current.enabled();
        int limit = patch.rateLimitPerMinute() != null ? patch.rateLimitPerMinute() : current.rateLimitPerMinute();
        if (limit < 1 || limit > 10000) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Giới hạn phải từ 1 đến 10000 lần/phút");
        }
        repository.updateEndpoint(code, enabled, limit, Instant.now());
        return view(repository.endpoint(code).orElseThrow());
    }

    @GetMapping("/logs")
    @RequiresPermission("user:manage")
    public List<LogView> logs(@RequestParam(required = false) String apiCode,
            @RequestParam(required = false) String clientCode,
            @RequestParam(required = false) String outcome,
            @RequestParam(required = false) Integer limit) {
        if (outcome != null && !OUTCOME.matcher(outcome).matches()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Kết quả không hợp lệ");
        }
        int size = limit == null ? 100 : Math.max(1, Math.min(limit, MAX_LOG_LIMIT));
        return repository.logs(blankToNull(apiCode), blankToNull(clientCode), blankToNull(outcome), size).stream()
                .map(ApiGatewayAdminController::view).toList();
    }

    @GetMapping("/logs/summary")
    @RequiresPermission("user:manage")
    public List<SummaryView> summary() {
        return repository.summary().stream()
                .map(s -> new SummaryView(s.apiCode(), s.total(), s.failed(), s.lastCalledAt())).toList();
    }

    /** Xóa nhật ký của đúng một API. Không cho xóa toàn bộ để tránh mất nhật ký ngoài ý muốn. */
    @DeleteMapping("/logs")
    @RequiresPermission("user:manage")
    public Map<String, Integer> purgeLogs(@RequestParam String apiCode) {
        if (blankToNull(apiCode) == null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Chọn một API để xóa nhật ký");
        }
        return Map.of("deleted", repository.purgeLogs(apiCode));
    }

    private ClientRow findClient(UUID id) {
        return repository.clientById(id).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy client"));
    }

    private static ClientView view(ClientRow c) {
        return new ClientView(c.id(), c.code(), c.name(), c.enabled(), c.createdAt(), c.rotatedAt(),
                c.keyEnc() != null);
    }

    private EndpointView view(EndpointRow e) {
        String clientCode = e.encryptionClientId() == null ? null
                : repository.clientById(e.encryptionClientId()).map(ClientRow::code).orElse(null);
        return new EndpointView(e.code(), e.method(), e.path(), e.description(), e.enabled(),
                e.rateLimitPerMinute(), e.updatedAt(), e.custom(), e.sqlData(), e.sqlCount(),
                e.custom() ? DynamicApiService.paramNames(e.sqlData(), e.sqlCount()) : List.of(), e.id(),
                e.decryptColumns(), e.accessKeyHash() != null, e.encryptionClientId(), clientCode);
    }

    private static LogView view(LogRow l) {
        return new LogView(l.id(), l.occurredAt(), l.apiCode(), l.clientCode(), l.method(), l.path(), l.status(),
                l.outcome(), l.durationMs(), l.remoteIp());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
