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
import vn.xnk.common.security.XnkSecurityProperties;

/**
 * Lấy ngưỡng duyệt hợp đồng từ {@code GET /api/master/v1/approval-thresholds} (master-service.yaml), có circuit
 * breaker. Gọi bằng chính token của người dùng đang thao tác, vì endpoint này yêu cầu {@code contract:read}.
 * Lỗi hoặc circuit mở thì ném ngoại lệ; {@link ApprovalPolicy} đổi thành 503.
 */
@Component
public class ApprovalThresholdClient {

    static final String PATH = "/api/master/v1/approval-thresholds";

    private final RestClient restClient;
    private final CircuitBreaker circuitBreaker;

    public ApprovalThresholdClient(RestClient.Builder builder, XnkSecurityProperties props) {
        this.restClient = builder.baseUrl(props.masterBaseUrl()).build();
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
        Supplier<List<ThresholdView>> call = () -> restClient.get()
                .uri(PATH)
                .headers(h -> currentBearer().ifPresent(h::setBearerAuth))
                .retrieve()
                .body(new ParameterizedTypeReference<List<ThresholdView>>() {
                });
        List<ThresholdView> all = CircuitBreaker.decorateSupplier(circuitBreaker, call).get();
        if (all == null) {
            return Optional.empty();
        }
        return all.stream()
                .filter(t -> currency.equals(t.currency()) && !t.effectiveFrom().isAfter(day))
                .max(Comparator.comparing(ThresholdView::effectiveFrom))
                .map(ThresholdView::amount);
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
