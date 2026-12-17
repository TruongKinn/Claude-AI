package vn.xnk.common.idempotency;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.ProblemJsonWriter;
import org.springframework.util.AntPathMatcher;

/**
 * Idempotency-Key (api-conventions mục 5, R17). Cùng khóa, cùng nội dung: trả lại kết quả đã lưu với
 * {@code Idempotency-Replayed: true}. Cùng khóa, khác nội dung: 422. Khóa giữ 24 giờ.
 */
public class IdempotencyFilter extends OncePerRequestFilter {

    public static final String HEADER = "Idempotency-Key";
    public static final String REPLAYED_HEADER = "Idempotency-Replayed";
    static final Duration TTL = Duration.ofHours(24);
    private static final int MAX_KEY_LENGTH = 100;

    private final IdempotencyKeyRepository repository;
    private final ObjectMapper json;
    private final List<String> requiredPaths;
    private final AntPathMatcher matcher = new AntPathMatcher();

    public IdempotencyFilter(IdempotencyKeyRepository repository, ObjectMapper json, List<String> requiredPaths) {
        this.repository = repository;
        this.json = json;
        this.requiredPaths = requiredPaths == null ? List.of() : List.copyOf(requiredPaths);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String method = request.getMethod();
        return !("POST".equals(method) || "PUT".equals(method) || "PATCH".equals(method));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String key = request.getHeader(HEADER);
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (key == null || key.isBlank()) {
            if (isRequired(request)) {
                ProblemJsonWriter.write(response, json, ErrorCode.IDEMPOTENCY_KEY_REQUIRED,
                        "Thiếu header Idempotency-Key", request.getRequestURI());
                return;
            }
            chain.doFilter(request, response);
            return;
        }
        if (auth == null || !auth.isAuthenticated() || key.length() > MAX_KEY_LENGTH) {
            chain.doFilter(request, response);
            return;
        }

        String userId = auth.getName();
        CachedBodyRequest cached = new CachedBodyRequest(request);
        String hash = hash(request.getMethod() + " " + request.getRequestURI() + "\n"
                + new String(cached.body(), StandardCharsets.UTF_8));

        if (repository.tryReserve(userId, key, hash, Instant.now().plus(TTL))) {
            processAndStore(cached, response, chain, userId, key);
            return;
        }
        IdempotencyKeyRepository.Stored stored = repository.find(userId, key).orElse(null);
        if (stored == null) {
            ProblemJsonWriter.write(response, json, ErrorCode.IDEMPOTENCY_REQUEST_IN_PROGRESS,
                    "Yêu cầu trùng khóa đang được xử lý", request.getRequestURI());
            return;
        }
        if (!stored.requestHash().equals(hash)) {
            ProblemJsonWriter.write(response, json, ErrorCode.IDEMPOTENCY_KEY_REUSED,
                    "Idempotency-Key đã dùng cho nội dung khác", request.getRequestURI());
            return;
        }
        if (stored.response() == null) {
            ProblemJsonWriter.write(response, json, ErrorCode.IDEMPOTENCY_REQUEST_IN_PROGRESS,
                    "Yêu cầu trùng khóa đang được xử lý", request.getRequestURI());
            return;
        }
        replay(stored.response(), response);
    }

    private void processAndStore(CachedBodyRequest request, HttpServletResponse response, FilterChain chain,
            String userId, String key) throws IOException, ServletException {
        ContentCachingResponseWrapper wrapper = new ContentCachingResponseWrapper(response);
        try {
            chain.doFilter(request, wrapper);
        } catch (IOException | ServletException | RuntimeException ex) {
            repository.release(userId, key);
            throw ex;
        }
        int status = wrapper.getStatus();
        if (status >= 500) {
            repository.release(userId, key);
        } else {
            String body = new String(wrapper.getContentAsByteArray(), StandardCharsets.UTF_8);
            String contentType = wrapper.getContentType();
            repository.store(userId, key, json.writeValueAsString(new StoredResponse(status, contentType,
                    Base64.getEncoder().encodeToString(body.getBytes(StandardCharsets.UTF_8)))));
        }
        wrapper.copyBodyToResponse();
    }

    private void replay(String storedJson, HttpServletResponse response) throws IOException {
        StoredResponse stored = json.readValue(storedJson, StoredResponse.class);
        response.setStatus(stored.status());
        if (stored.contentType() != null) {
            response.setContentType(stored.contentType());
        }
        response.setHeader(REPLAYED_HEADER, "true");
        response.getOutputStream().write(Base64.getDecoder().decode(stored.bodyBase64()));
    }

    private boolean isRequired(HttpServletRequest request) {
        return requiredPaths.stream().anyMatch(p -> matcher.match(p, request.getRequestURI()));
    }

    static String hash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    record StoredResponse(int status, String contentType, String bodyBase64) {
    }

    /** Đọc thân yêu cầu một lần để băm, rồi trả lại cho controller. */
    static final class CachedBodyRequest extends HttpServletRequestWrapper {

        private final byte[] body;

        CachedBodyRequest(HttpServletRequest request) throws IOException {
            super(request);
            this.body = request.getInputStream().readAllBytes();
        }

        byte[] body() {
            return body;
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override
                public boolean isFinished() {
                    return in.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException();
                }

                @Override
                public int read() {
                    return in.read();
                }
            };
        }
    }
}
