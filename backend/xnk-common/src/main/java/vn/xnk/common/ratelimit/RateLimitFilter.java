package vn.xnk.common.ratelimit;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.BucketConfiguration;
import io.github.bucket4j.ConsumptionProbe;
import io.github.bucket4j.distributed.proxy.ProxyManager;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.ProblemJsonWriter;

/**
 * Giới hạn tần suất bằng Bucket4j với bộ đếm Redis (R23). Vượt ngưỡng trả 429 kèm {@code Retry-After}
 * và {@code X-RateLimit-Remaining: 0}. Chạy sau xác thực để đếm được theo người dùng.
 */
public class RateLimitFilter extends OncePerRequestFilter {

    static final String KEY_PREFIX = "xnk:rl:";

    private final RateLimitProperties properties;
    private final ProxyManager<String> proxyManager;
    private final ObjectMapper json;
    private final AntPathMatcher matcher = new AntPathMatcher();

    public RateLimitFilter(RateLimitProperties properties, ProxyManager<String> proxyManager, ObjectMapper json) {
        this.properties = properties;
        this.proxyManager = proxyManager;
        this.json = json;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        RateLimitProperties.Rule rule = matchRule(request.getRequestURI());
        if (!properties.enabled() || rule == null) {
            chain.doFilter(request, response);
            return;
        }

        String identity = rule.key() == RateLimitProperties.KeyType.USER ? userOrIp(request) : request.getRemoteAddr();
        BucketConfiguration configuration = BucketConfiguration.builder()
                .addLimit(Bandwidth.builder()
                        .capacity(rule.capacity())
                        .refillGreedy(rule.capacity(), rule.window())
                        .build())
                .build();
        Bucket bucket = proxyManager.builder().build(KEY_PREFIX + rule.name() + ":" + identity, () -> configuration);

        response.setHeader("X-RateLimit-Limit", String.valueOf(rule.capacity()));
        ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
        if (probe.isConsumed()) {
            response.setHeader("X-RateLimit-Remaining", String.valueOf(probe.getRemainingTokens()));
            chain.doFilter(request, response);
            return;
        }
        long retryAfter = Math.max(1, TimeUnit.NANOSECONDS.toSeconds(probe.getNanosToWaitForRefill()) + 1);
        response.setHeader("Retry-After", String.valueOf(retryAfter));
        response.setHeader("X-RateLimit-Remaining", "0");
        ProblemJsonWriter.write(response, json, ErrorCode.RATE_LIMITED,
                "Vượt giới hạn tần suất, thử lại sau " + retryAfter + " giây", request.getRequestURI());
    }

    private RateLimitProperties.Rule matchRule(String path) {
        return properties.rules().stream()
                .filter(r -> matcher.match(r.pathPattern(), path))
                .findFirst()
                .orElse(null);
    }

    private static String userOrIp(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getName() != null) {
            return "u:" + auth.getName();
        }
        return "ip:" + request.getRemoteAddr();
    }
}
