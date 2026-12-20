package vn.xnk.trade.contract;

import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import vn.xnk.common.security.ServiceTokenProvider;
import vn.xnk.common.security.XnkSecurityProperties;

/**
 * Lấy ngưỡng duyệt hợp đồng từ master-service, có circuit breaker.
 * <ul>
 *   <li>Có người dùng đang thao tác: gọi {@code GET /api/master/v1/approval-thresholds} bằng token của họ
 *       (endpoint đòi {@code contract:read}).</li>
 *   <li>Không có người dùng (job AI tự duyệt chạy nền): gọi {@code GET /internal/approval-thresholds} bằng token
 *       dịch vụ, không đòi quyền người dùng.</li>
 * </ul>
 * Lỗi hoặc circuit mở thì ném ngoại lệ; {@link ApprovalPolicy} đổi thành 503.
 */
@Component
public class ApprovalThresholdClient {

    static final String PATH = "/api/master/v1/approval-thresholds";
    static final String INTERNAL_PATH = "/internal/approval-thresholds";

    private static final ParameterizedTypeReference<List<ThresholdView>> TYPE = new ParameterizedTypeReference<>() {
    };

    private final RestClient restClient;
    private final ServiceTokenProvider tokens;
    private final CircuitBreaker circuitBreaker;

    public ApprovalThresholdClient(RestClient.Builder builder, XnkSecurityProperties props,
            ServiceTokenProvider tokens) {
        this.restClient = builder.baseUrl(props.masterBaseUrl()).build();
        this.tokens = tokens;
        this.circuitBreaker = CircuitBreakerRegistry.of(CircuitBreakerConfig.custom()
                        .slidingWindowSize(20)
                        .minimumNumberOfCalls(5)
                        .failureRateThreshold(50)
                        .waitDurationInOpenState(Duration.ofSeconds(10))
                        .build())
                .circuitBreaker("master-approval-thresholds");
    }

    /** Ngưỡng có hiệu lực của đồng tiền vào ngày đó: {@code effectiveFrom} muộn nhất không vượt quá ngày. */
    public Optional<BigDecimal> effectiveThreshold(String currency, LocalDate day) {
        Optional<String> bearer = currentBearer();
        Supplier<List<ThresholdView>> call = () -> bearer.isPresent()
                ? fetch(PATH, bearer.get())
                : fetch(INTERNAL_PATH, tokens.token());
        List<ThresholdView> all = CircuitBreaker.decorateSupplier(circuitBreaker, call).get();
        if (all == null) {
            return Optional.empty();
        }
        return all.stream()
                .filter(t -> currency.equals(t.currency()) && !t.effectiveFrom().isAfter(day))
                .max(Comparator.comparing(ThresholdView::effectiveFrom))
                .map(ThresholdView::amount);
    }

    private List<ThresholdView> fetch(String path, String token) {
        return restClient.get()
                .uri(path)
                .headers(h -> h.setBearerAuth(token))
                .retrieve()
                .body(TYPE);
    }

    private static Optional<String> currentBearer() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwt) {
            return Optional.of(jwt.getToken().getTokenValue());
        }
        return Optional.empty();
    }

    /** Phần của {@code ApprovalThreshold} cần cho trade. */
    public record ThresholdView(String currency, BigDecimal amount, LocalDate effectiveFrom) {
    }
}
