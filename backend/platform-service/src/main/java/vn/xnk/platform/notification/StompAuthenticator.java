package vn.xnk.platform.notification;

import com.nimbusds.jwt.JWTParser;
import java.security.Principal;
import java.util.HashMap;
import java.util.Map;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;
import vn.xnk.common.security.XnkSecurityProperties;

/**
 * Xác thực JWT ở khung {@code CONNECT} của STOMP theo issuer được tin cậy (R6, events.md mục 7).
 * Token thiếu, sai chữ ký, hết hạn hoặc issuer lạ: từ chối và đóng phiên.
 */
@Component
public class StompAuthenticator implements ChannelInterceptor {

    private static final String BEARER = "Bearer ";

    private final Map<String, JwtDecoder> decoders = new HashMap<>();

    public StompAuthenticator(XnkSecurityProperties props) {
        for (XnkSecurityProperties.Issuer issuer : props.issuers()) {
            NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(issuer.jwkSetUri()).build();
            decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(issuer.issuerUri()));
            decoders.put(issuer.issuerUri(), decoder);
        }
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || !StompCommand.CONNECT.equals(accessor.getCommand())) {
            return message;
        }
        String header = accessor.getFirstNativeHeader("Authorization");
        if (header == null || !header.startsWith(BEARER)) {
            throw new MessageDeliveryException("Thiếu token");
        }
        Principal principal = authenticate(header.substring(BEARER.length()).trim());
        accessor.setUser(principal);
        return message;
    }

    /** Principal của phiên là {@code sub} của Keycloak; đó cũng là đích gửi theo người dùng. */
    Principal authenticate(String token) {
        try {
            String issuer = JWTParser.parse(token).getJWTClaimsSet().getIssuer();
            JwtDecoder decoder = issuer == null ? null : decoders.get(issuer);
            if (decoder == null) {
                throw new MessageDeliveryException("Issuer không được tin cậy");
            }
            Jwt jwt = decoder.decode(token);
            String sub = jwt.getSubject();
            return new StompPrincipal(sub);
        } catch (MessageDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new MessageDeliveryException("Token không hợp lệ hoặc đã hết hạn");
        }
    }

    /** Principal của phiên STOMP: tên là {@code sub}. */
    public record StompPrincipal(String sub) implements Principal {

        @Override
        public String getName() {
            return sub;
        }
    }
}
