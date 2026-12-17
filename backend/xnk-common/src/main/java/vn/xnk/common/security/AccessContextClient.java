package vn.xnk.common.security;

import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import java.time.Duration;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Gọi {@code GET /internal/users/{sub}/access-context} ở master-service (R7), có circuit breaker (Resilience4j).
 * Trả {@code null} khi master báo người dùng không tồn tại hoặc bị vô hiệu.
 */
@Component
public class AccessContextClient {

    private final RestClient restClient;
    private final ServiceTokenProvider tokens;
    private final boolean useServiceToken;
    private final CircuitBreaker circuitBreaker;

    public AccessContextClient(RestClient.Builder builder, XnkSecurityProperties props, ServiceTokenProvider tokens) {
        this.restClient = builder.baseUrl(props.masterBaseUrl()).build();
        this.tokens = tokens;
        this.useServiceToken = StringUtils.hasText(props.tokenUri());
        this.circuitBreaker = CircuitBreakerRegistry.of(CircuitBreakerConfig.custom()
                        .slidingWindowSize(20)
                        .minimumNumberOfCalls(5)
                        .failureRateThreshold(50)
                        .waitDurationInOpenState(Duration.ofSeconds(10))
                        .build())
                .circuitBreaker("master-access-context");
    }

    public AccessContext fetch(String sub) {
        Supplier<AccessContext> call = () -> restClient.get()
                .uri("/internal/users/{sub}/access-context", sub)
                .headers(h -> {
                    if (useServiceToken) {
                        h.setBearerAuth(tokens.token());
                    }
                })
                .exchange((request, response) -> {
                    if (response.getStatusCode().value() == 404) {
                        return null;
                    }
                    if (response.getStatusCode().isError()) {
                        throw new RestClientException("master-service trả " + response.getStatusCode());
                    }
                    return response.bodyTo(AccessContext.class);
                });
        return CircuitBreaker.decorateSupplier(circuitBreaker, call).get();
    }
}
