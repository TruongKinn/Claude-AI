package vn.xnk.common.security;

import java.util.HashMap;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationManagerResolver;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationProvider;
import org.springframework.security.oauth2.server.resource.authentication.JwtIssuerAuthenticationManagerResolver;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Resource server chấp nhận token từ hai issuer (R6). Token của issuer khác bị 401.
 * {@code /actuator/health/**} mở; mọi endpoint khác cần token.
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSecurity
public class MultiIssuerSecurityConfig {

    @Bean
    public SecurityFilterChain apiSecurityFilterChain(HttpSecurity http, XnkSecurityProperties props) throws Exception {
        AuthenticationManagerResolver<String> byIssuer = issuerResolver(props);
        http
                .csrf(csrf -> csrf.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/health/**").permitAll()
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth2 -> oauth2
                        .authenticationManagerResolver(new JwtIssuerAuthenticationManagerResolver(byIssuer)));
        return http.build();
    }

    /** Chọn AuthenticationManager theo claim iss; issuer không được tin cậy thì 401. */
    static AuthenticationManagerResolver<String> issuerResolver(XnkSecurityProperties props) {
        Map<String, AuthenticationManager> managers = new HashMap<>();
        for (XnkSecurityProperties.Issuer issuer : props.issuers()) {
            NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(issuer.jwkSetUri()).build();
            OAuth2TokenValidator<org.springframework.security.oauth2.jwt.Jwt> validator =
                    JwtValidators.createDefaultWithIssuer(issuer.issuerUri());
            decoder.setJwtValidator(validator);
            managers.put(issuer.issuerUri(), new ProviderManager(new JwtAuthenticationProvider(decoder)));
        }
        return issuerUri -> {
            AuthenticationManager manager = managers.get(issuerUri);
            if (manager == null) {
                throw new InvalidBearerTokenException("Issuer không được tin cậy");
            }
            return manager;
        };
    }
}
