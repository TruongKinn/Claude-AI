package vn.xnk.common.idempotency;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.security.autoconfigure.web.servlet.SecurityFilterProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ObjectMapper;

@Configuration(proxyBeanMethods = false)
public class IdempotencyConfig {

    @Bean
    public FilterRegistrationBean<IdempotencyFilter> xnkIdempotencyFilterRegistration(
            IdempotencyKeyRepository repository, ObjectMapper json,
            @Value("${xnk.idempotency.required-paths:}") List<String> requiredPaths) {
        FilterRegistrationBean<IdempotencyFilter> registration =
                new FilterRegistrationBean<>(new IdempotencyFilter(repository, json, requiredPaths));
        // Sau chuỗi bảo mật để biết người dùng; trước controller.
        registration.setOrder(SecurityFilterProperties.DEFAULT_FILTER_ORDER + 10);
        return registration;
    }
}
