package vn.xnk.platform.documentcheck;

import io.github.bucket4j.distributed.proxy.ProxyManager;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.security.autoconfigure.web.servlet.SecurityFilterProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.ratelimit.PartnerQuotaResolver;
import vn.xnk.common.ratelimit.RateLimitFilter;
import vn.xnk.common.ratelimit.RateLimitProperties;
import vn.xnk.common.ratelimit.RateLimitProperties.KeyType;
import vn.xnk.common.ratelimit.RateLimitProperties.Rule;

/**
 * Giới hạn 10 lần chạy đối chiếu mỗi phút cho mỗi người dùng. Dùng lại bộ lọc của xnk-common, nhưng luật trong
 * {@code xnk.rate-limit.rules} chỉ phân biệt theo đường dẫn, nên xem lịch sử (GET cùng đường dẫn) sẽ ăn vào hạn mức;
 * bộ lọc riêng này chỉ đếm POST.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(DocumentCheckProperties.class)
public class DocumentCheckConfig {

    static final int RUNS_PER_MINUTE = 10;

    /** Bộ lọc giới hạn tần suất chỉ áp cho POST. */
    static final class RunRateLimitFilter extends RateLimitFilter {

        RunRateLimitFilter(RateLimitProperties properties, ProxyManager<String> proxyManager, ObjectMapper json,
                PartnerQuotaResolver partnerQuota) {
            super(properties, proxyManager, json, partnerQuota);
        }

        @Override
        protected boolean shouldNotFilter(HttpServletRequest request) {
            return !"POST".equals(request.getMethod());
        }
    }

    @Bean
    public FilterRegistrationBean<RunRateLimitFilter> documentCheckRateLimitFilterRegistration(
            RateLimitProperties shared, ProxyManager<String> xnkRateLimitProxyManager, ObjectMapper json,
            PartnerQuotaResolver xnkPartnerQuotaResolver) {
        RateLimitProperties runs = new RateLimitProperties(shared.enabled(), List.of(new Rule("document-check",
                DocumentCheckController.PATH, RUNS_PER_MINUTE, Duration.ofMinutes(1), KeyType.USER)));
        FilterRegistrationBean<RunRateLimitFilter> registration = new FilterRegistrationBean<>(
                new RunRateLimitFilter(runs, xnkRateLimitProxyManager, json, xnkPartnerQuotaResolver));
        // Ngay sau bộ lọc chung: đã xác thực nên đếm được theo người dùng.
        registration.setOrder(SecurityFilterProperties.DEFAULT_FILTER_ORDER + 6);
        return registration;
    }
}
