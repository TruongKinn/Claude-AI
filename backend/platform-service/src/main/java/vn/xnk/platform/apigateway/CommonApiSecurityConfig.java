package vn.xnk.platform.apigateway;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;

/**
 * Chuỗi bảo mật riêng cho API common. Không dùng JWT: gateway tự xác thực bằng x-api-key hoặc Basic.
 * Chuỗi có thứ tự 1 nên được chọn trước chuỗi JWT của xnk-common cho đúng đường dẫn này.
 */
@Configuration(proxyBeanMethods = false)
public class CommonApiSecurityConfig {

    @Bean
    @Order(1)
    SecurityFilterChain commonApiSecurityFilterChain(HttpSecurity http, CommonApiGateway gateway) throws Exception {
        http.securityMatcher(CommonApiGateway.PREFIX + "**")
                .csrf(csrf -> csrf.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .addFilterBefore(gateway.asFilter(), AuthorizationFilter.class);
        return http.build();
    }
}
