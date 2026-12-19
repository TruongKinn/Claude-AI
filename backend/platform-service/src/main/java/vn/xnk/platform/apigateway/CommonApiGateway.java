package vn.xnk.platform.apigateway;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.ProblemJsonWriter;
import vn.xnk.platform.apigateway.ApiGatewayRepository.ClientRow;
import vn.xnk.platform.apigateway.ApiGatewayRepository.EndpointRow;
import vn.xnk.platform.apigateway.ApiGatewayRepository.LogEntry;

/**
 * Cổng API common: xác thực client (x-api-key hoặc Basic), kiểm tra API đang bật, giới hạn tốc độ theo
 * client và API, và ghi nhật ký mọi lần gọi. Chỉ áp dụng cho {@code /api/common/v1/**}.
 *
 * <p>Giới hạn tốc độ lưu trong bộ nhớ của từng instance (cửa sổ cố định 60 giây). Khi chạy nhiều instance,
 * giới hạn thực tế là số instance nhân với giá trị cấu hình.
 */
@Component
public class CommonApiGateway {

    public static final String PREFIX = "/api/common/v1/";
    static final String API_KEY_HEADER = "x-api-key";
    private static final long WINDOW_MILLIS = 60_000L;
    private static final Logger log = LoggerFactory.getLogger(CommonApiGateway.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ApiGatewayRepository repository;
    private final ObjectMapper json;
    private final Clock clock = Clock.systemUTC();
    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    public CommonApiGateway(ApiGatewayRepository repository, ObjectMapper json) {
        this.repository = repository;
        this.json = json;
    }

    /** Bộ đếm của một cửa sổ 60 giây. */
    record Window(long startMillis, int count) {
    }

    /** Sinh khóa mới: 32 byte ngẫu nhiên, mã hóa base64url, có tiền tố {@code xnk_}. */
    public static String newSecret() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return "xnk_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** SHA-256 dạng hex của khóa. Khóa có entropy cao nên băm nhanh là đủ. */
    public static String hash(String secret) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("JVM thiếu SHA-256", e);
        }
    }

    /** Trả về true nếu lần gọi còn trong hạn mức của cửa sổ hiện tại. */
    public boolean tryAcquire(String key, int limit, long nowMillis) {
        Window w = windows.compute(key, (k, cur) -> cur == null || nowMillis - cur.startMillis() >= WINDOW_MILLIS
                ? new Window(nowMillis, 1)
                : new Window(cur.startMillis(), cur.count() + 1));
        return w.count() <= limit;
    }

    /** Lọc servlet: chỉ xử lý đường dẫn {@code /api/common/v1/**}. */
    public OncePerRequestFilter asFilter() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                    FilterChain chain) throws ServletException, IOException {
                handle(request, response, chain);
            }
        };
    }

    void handle(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long started = System.nanoTime();
        String path = request.getRequestURI();
        String method = request.getMethod();
        String remoteIp = request.getRemoteAddr();

        String rest = path.substring(PREFIX.length());
        int slash = rest.indexOf('/');
        String apiCode = slash < 0 ? rest : rest.substring(0, slash);

        Optional<EndpointRow> endpoint = findEndpoint(apiCode);
        if (endpoint.isEmpty() || !endpoint.get().method().equalsIgnoreCase(method)
                || !endpoint.get().path().equalsIgnoreCase(path)) {
            reject(request, response, null, null, ErrorCode.NOT_FOUND, "API không tồn tại", started, remoteIp,
                    "NOT_FOUND");
            return;
        }
        EndpointRow api = endpoint.get();

        Optional<ClientRow> client = authenticate(request);
        if (client.isEmpty()) {
            response.setHeader("WWW-Authenticate", "Basic realm=\"xnk-common-api\"");
            reject(request, response, api.code(), null, ErrorCode.UNAUTHENTICATED,
                    "Thiếu hoặc sai x-api-key / Basic", started, remoteIp, "AUTH_FAILED");
            return;
        }
        ClientRow who = client.get();
        if (!who.enabled()) {
            reject(request, response, api.code(), who.code(), ErrorCode.ACCESS_DENIED, "Client đã bị tắt", started,
                    remoteIp, "CLIENT_DISABLED");
            return;
        }
        if (!api.enabled()) {
            reject(request, response, api.code(), who.code(), ErrorCode.ACCESS_DENIED, "API đang tắt", started,
                    remoteIp, "API_DISABLED");
            return;
        }
        if (!tryAcquire(who.code() + "|" + api.code(), api.rateLimitPerMinute(), clock.millis())) {
            response.setHeader("Retry-After", "60");
            reject(request, response, api.code(), who.code(), ErrorCode.RATE_LIMITED,
                    "Vượt quá giới hạn " + api.rateLimitPerMinute() + " lần/phút", started, remoteIp,
                    "RATE_LIMITED");
            return;
        }

        try {
            chain.doFilter(request, response);
        } catch (IOException | ServletException | RuntimeException e) {
            record(api.code(), who.code(), method, path, 500, "ERROR", started, remoteIp);
            throw e;
        }
        int status = response.getStatus();
        record(api.code(), who.code(), method, path, status, status < 400 ? "OK" : "ERROR", started, remoteIp);
    }

    /** API động tìm theo UUID trong đường dẫn; API cố định (ping) tìm theo mã. */
    private Optional<EndpointRow> findEndpoint(String segment) {
        if (segment.isEmpty()) {
            return Optional.empty();
        }
        try {
            return repository.endpointById(java.util.UUID.fromString(segment));
        } catch (IllegalArgumentException notUuid) {
            return repository.endpoint(segment).filter(e -> !e.custom());
        }
    }

    /** Xác thực theo x-api-key trước, sau đó Basic (username = mã client, password = khóa). */
    Optional<ClientRow> authenticate(HttpServletRequest request) {
        String key = request.getHeader(API_KEY_HEADER);
        if (key != null && !key.isBlank()) {
            return repository.clientBySecretHash(hash(key.trim()));
        }
        String auth = request.getHeader("Authorization");
        if (auth == null || !auth.regionMatches(true, 0, "Basic ", 0, 6)) {
            return Optional.empty();
        }
        String decoded;
        try {
            decoded = new String(Base64.getDecoder().decode(auth.substring(6).trim()), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
        int colon = decoded.indexOf(':');
        if (colon <= 0) {
            return Optional.empty();
        }
        Optional<ClientRow> client = repository.clientByCode(decoded.substring(0, colon));
        if (client.isEmpty()) {
            return Optional.empty();
        }
        byte[] expected = client.get().secretHash().getBytes(StandardCharsets.UTF_8);
        byte[] actual = hash(decoded.substring(colon + 1)).getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(expected, actual) ? client : Optional.empty();
    }

    private void reject(HttpServletRequest request, HttpServletResponse response, String apiCode, String clientCode,
            ErrorCode code, String detail, long started, String remoteIp, String outcome) throws IOException {
        ProblemJsonWriter.write(response, json, code, detail, request.getRequestURI());
        record(apiCode, clientCode, request.getMethod(), request.getRequestURI(), code.status().value(), outcome,
                started, remoteIp);
    }

    private void record(String apiCode, String clientCode, String method, String path, int status, String outcome,
            long started, String remoteIp) {
        int durationMs = (int) Math.min(Integer.MAX_VALUE, (System.nanoTime() - started) / 1_000_000L);
        try {
            repository.insertLog(new LogEntry(Instant.now(clock), apiCode, clientCode, method, path, status, outcome,
                    durationMs, remoteIp));
        } catch (RuntimeException e) {
            // Lỗi ghi nhật ký không được làm hỏng lời gọi API; ghi lỗi ra log hệ thống.
            log.error("Không ghi được nhật ký API {}", apiCode, e);
        }
    }
}
