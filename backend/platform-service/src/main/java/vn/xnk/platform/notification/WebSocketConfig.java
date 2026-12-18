package vn.xnk.platform.notification;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * Kênh thời gian thực STOMP (contracts/events.md mục 7, R22). Đường bắt tay HTTP cho phép mọi yêu cầu vì trình duyệt
 * không gửi được header khi mở WebSocket; token Bearer được kiểm ở khung {@code CONNECT} ({@link StompAuthenticator}).
 * Thông báo đi qua Redis pub/sub để nhiều instance phát đúng phiên ({@link NotificationPublisher}).
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final StompAuthenticator authenticator;
    private final String endpoint;
    private final String allowedOrigins;
    private final String redisChannel;

    public WebSocketConfig(StompAuthenticator authenticator,
            @Value("${xnk.websocket.endpoint}") String endpoint,
            @Value("${xnk.websocket.allowed-origins}") String allowedOrigins,
            @Value("${xnk.websocket.redis-channel}") String redisChannel) {
        this.authenticator = authenticator;
        this.endpoint = endpoint;
        this.allowedOrigins = allowedOrigins;
        this.redisChannel = redisChannel;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint(endpoint).setAllowedOriginPatterns(allowedOrigins.split(","));
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/queue");
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(authenticator);
    }

    /** Đường bắt tay WebSocket không yêu cầu Bearer; việc xác thực thực hiện ở CONNECT. */
    @Bean
    @Order(Ordered.HIGHEST_PRECEDENCE)
    public SecurityFilterChain websocketHandshakeChain(HttpSecurity http) throws Exception {
        http.securityMatcher(endpoint, endpoint + "/**")
                .csrf(csrf -> csrf.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
        return http.build();
    }

    /** Nhận thông báo từ Redis và chuyển tới phiên STOMP trên instance này. */
    @Bean
    public RedisMessageListenerContainer notificationRelayContainer(RedisConnectionFactory connections,
            NotificationPublisher publisher) {
        RedisMessageListenerContainer container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connections);
        container.addMessageListener(publisher, new ChannelTopic(redisChannel));
        return container;
    }
}
