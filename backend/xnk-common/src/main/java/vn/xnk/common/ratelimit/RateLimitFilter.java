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
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.http.server.PathContainer;
import org.springframework.http.server.RequestPath;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.ProblemJsonWriter;

/**
 * Giới hạn tần suất bằng Bucket4j với bộ đếm Redis (R23). Vượt ngưỡng trả 429 kèm {@code Retry-After}
 * và {@code X-RateLimit-Remaining: 0}. Chạy sau xác thực để đếm được theo người dùng.
 *
 * <p>Nhóm thường: chỉ nhóm đầu tiên khớp đường dẫn được áp (như trước). Nhóm {@link RateLimitProperties.KeyType#PARTNER}
 * (FR-034, hạn mức ngày theo đối tác) được áp thêm bên cạnh, và chỉ với tài khoản cổng.
 *
 * <p>Đường dẫn được so bằng {@link PathPattern} trên từng đoạn đã giải mã, giống cách Spring MVC chọn controller; so
 * chuỗi URI thô thì viết {@code %64ocument} thay cho {@code document} sẽ thoát giới hạn.
 */
public class RateLimitFilter extends OncePerRequestFilter {

    static final String KEY_PREFIX = "xnk:rl:";

    private final RateLimitProperties properties;
    private final ProxyManager<String> proxyManager;
    private final ObjectMapper json;
    private final PartnerQuotaResolver partnerQuota;
    private final List<CompiledRule> compiledRules;

    public RateLimitFilter(RateLimitProperties properties, ProxyManager<String> proxyManager, ObjectMapper json,
            PartnerQuotaResolver partnerQuota) {
        this.properties = properties;
        this.proxyManager = proxyManager;
        this.json = json;
        this.partnerQuota = partnerQuota;
        this.compiledRules = properties.rules().stream()
                .map(r -> new CompiledRule(r, PathPatternParser.defaultInstance.parse(r.pathPattern())))
                .toList();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!properties.enabled()) {
            chain.doFilter(request, response);
            return;
        }
        PathContainer path = RequestPath.parse(request.getRequestURI(), request.getContextPath())
                .pathWithinApplication();
        List<Check> checks = new ArrayList<>();
        RateLimitProperties.Rule rule = matchRule(path);
        if (rule != null) {
            checks.add(new Check(rule, identityOf(rule, request)));
        }
        List<RateLimitProperties.Rule> partnerRules = matchPartnerRules(path);
        if (!partnerRules.isEmpty()) {
            partnerQuota.partnerKey().ifPresent(key -> partnerRules.forEach(r -> checks.add(new Check(r, key))));
        }
        if (checks.isEmpty()) {
            chain.doFilter(request, response);
            return;
        }

        Check primary = checks.get(0);
        response.setHeader("X-RateLimit-Limit", String.valueOf(primary.rule().capacity()));
        for (Check check : checks) {
            Bucket bucket = proxyManager.builder().build(KEY_PREFIX + check.rule().name() + ":" + check.identity(),
                    () -> configurationOf(check.rule()));
            ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
            if (!probe.isConsumed()) {
                reject(request, response, check, probe);
                return;
            }
            if (check == primary) {
                response.setHeader("X-RateLimit-Remaining", String.valueOf(probe.getRemainingTokens()));
            }
        }
        chain.doFilter(request, response);
    }

    private void reject(HttpServletRequest request, HttpServletResponse response, Check check,
            ConsumptionProbe probe) throws IOException {
        long retryAfter = Math.max(1, TimeUnit.NANOSECONDS.toSeconds(probe.getNanosToWaitForRefill()) + 1);
        response.setHeader("X-RateLimit-Limit", String.valueOf(check.rule().capacity()));
        response.setHeader("Retry-After", String.valueOf(retryAfter));
        response.setHeader("X-RateLimit-Remaining", "0");
        ProblemJsonWriter.write(response, json, ErrorCode.RATE_LIMITED,
                "Vượt giới hạn tần suất, thử lại sau " + retryAfter + " giây", request.getRequestURI());
    }

    private static BucketConfiguration configurationOf(RateLimitProperties.Rule rule) {
        return BucketConfiguration.builder()
                .addLimit(Bandwidth.builder()
                        .capacity(rule.capacity())
                        .refillGreedy(rule.capacity(), rule.window())
                        .build())
                .build();
    }

    private RateLimitProperties.Rule matchRule(PathContainer path) {
        return compiledRules.stream()
                .filter(c -> c.rule().key() != RateLimitProperties.KeyType.PARTNER)
                .filter(c -> c.pattern().matches(path))
                .map(CompiledRule::rule)
                .findFirst()
                .orElse(null);
    }

    private List<RateLimitProperties.Rule> matchPartnerRules(PathContainer path) {
        return compiledRules.stream()
                .filter(c -> c.rule().key() == RateLimitProperties.KeyType.PARTNER)
                .filter(c -> c.pattern().matches(path))
                .map(CompiledRule::rule)
                .toList();
    }

    private static String identityOf(RateLimitProperties.Rule rule, HttpServletRequest request) {
        return rule.key() == RateLimitProperties.KeyType.USER ? userOrIp(request) : request.getRemoteAddr();
    }

    private static String userOrIp(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getName() != null) {
            return "u:" + auth.getName();
        }
        return "ip:" + request.getRemoteAddr();
    }

    /** Luật kèm mẫu đường dẫn đã biên dịch. */
    private record CompiledRule(RateLimitProperties.Rule rule, PathPattern pattern) {
    }

    /** Một lần đếm: nhóm và định danh đã xác định. */
    private record Check(RateLimitProperties.Rule rule, String identity) {
    }
}
