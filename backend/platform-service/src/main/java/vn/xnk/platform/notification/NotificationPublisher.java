package vn.xnk.platform.notification;

import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/**
 * Đẩy thông báo tới đúng phiên WebSocket (R22). Instance nhận sự kiện đẩy nó lên Redis pub/sub; mọi instance
 * đang nghe kênh đều nhận và gửi tới phiên STOMP của người dùng nếu phiên đó nối vào instance này.
 */
@Component
public class NotificationPublisher implements MessageListener {

    /** Đích người dùng trên STOMP (contracts/events.md mục 7). */
    public static final String DESTINATION = "/queue/notifications";

    /** Gói tin trên Redis: định danh người nhận bằng {@code sub} của Keycloak (khớp Principal của phiên). */
    public record Relay(String keycloakSub, NotificationView notification) {
    }

    private final StringRedisTemplate redis;
    private final SimpMessagingTemplate stomp;
    private final ObjectMapper json;
    private final String channel;

    public NotificationPublisher(StringRedisTemplate redis, SimpMessagingTemplate stomp, ObjectMapper json,
            @Value("${xnk.websocket.redis-channel}") String channel) {
        this.redis = redis;
        this.stomp = stomp;
        this.json = json;
        this.channel = channel;
    }

    public void publish(String keycloakSub, NotificationView notification) {
        redis.convertAndSend(channel, json.writeValueAsString(new Relay(keycloakSub, notification)));
    }

    /** Nhận từ Redis và gửi cho phiên STOMP của người dùng trên instance này. */
    @Override
    public void onMessage(Message message, byte[] pattern) {
        Relay relay = json.readValue(message.getBody(), Relay.class);
        stomp.convertAndSendToUser(relay.keycloakSub(), DESTINATION, relay.notification());
    }
}
