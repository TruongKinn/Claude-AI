package vn.xnk.common.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Header bảo mật và CORS dùng chung (contracts/api-conventions.md, FR-034). Hai bộ lọc được đăng ký trước chuỗi bảo
 * mật để header có mặt cả trên phản hồi 401/403 và để preflight OPTIONS được xử lý trước khi xác thực.
 *
 * <p>Origin cho CORS đọc từ {@code xnk.cors.allowed-origins}; mặc định là đúng hai frontend
 * {@code https://noibo.localhost} và {@code https://doitac.localhost}. Không bao giờ dùng {@code *}.
 */
@Configuration(proxyBeanMethods = false)
public class SecurityHeadersConfig {

    static final String HSTS = "max-age=31536000";
    static final String CONTENT_SECURITY_POLICY =
            "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'";
    static final String REFERRER_POLICY = "strict-origin-when-cross-origin";
    static final String DEFAULT_ORIGINS = "https://noibo.localhost,https://doitac.localhost";

    @Bean
    public FilterRegistrationBean<OncePerRequestFilter> xnkSecurityHeadersFilter() {
        FilterRegistrationBean<OncePerRequestFilter> registration =
                new FilterRegistrationBean<>(new SecurityHeadersFilter());
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        registration.addUrlPatterns("/*");
        return registration;
    }

    @Bean
    public FilterRegistrationBean<CorsFilter> xnkCorsFilter(
            @Value("${xnk.cors.allowed-origins:" + DEFAULT_ORIGINS + "}") List<String> allowedOrigins) {
        FilterRegistrationBean<CorsFilter> registration =
                new FilterRegistrationBean<>(new CorsFilter(corsSource(allowedOrigins)));
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);
        registration.addUrlPatterns("/*");
        return registration;
    }

    static UrlBasedCorsConfigurationSource corsSource(List<String> allowedOrigins) {
        List<String> origins = allowedOrigins.stream().map(String::trim).filter(o -> !o.isEmpty()).toList();
        if (origins.contains("*")) {
            throw new IllegalStateException("xnk.cors.allowed-origins không được dùng '*'");
        }
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of(HttpHeaders.AUTHORIZATION, HttpHeaders.CONTENT_TYPE,
                HttpHeaders.IF_MATCH, HttpHeaders.ACCEPT_LANGUAGE, "Idempotency-Key", "X-Request-Id"));
        config.setExposedHeaders(List.of(HttpHeaders.ETAG, HttpHeaders.LOCATION, "Idempotency-Replayed"));
        config.setAllowCredentials(false);
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    /** Gắn bốn header bảo mật trước khi chuỗi lọc chạy, để cả phản hồi lỗi cũng có header. */
    static final class SecurityHeadersFilter extends OncePerRequestFilter {

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            response.setHeader("Strict-Transport-Security", HSTS);
            response.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY);
            response.setHeader("X-Content-Type-Options", "nosniff");
            response.setHeader("Referrer-Policy", REFERRER_POLICY);
            chain.doFilter(request, response);
        }
    }
}
