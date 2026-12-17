package vn.xnk.common.security;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

/** Token client-credentials của chính service, dùng khi gọi {@code /internal/...} (api-conventions mục 1). */
@Component
public class ServiceTokenProvider {

    private static final long SAFETY_MARGIN_SECONDS = 30;

    private final RestClient client;
    private final XnkSecurityProperties props;
    private String token;
    private Instant expiresAt = Instant.EPOCH;

    public ServiceTokenProvider(RestClient.Builder builder, XnkSecurityProperties props) {
        this.client = builder.build();
        this.props = props;
    }

    public synchronized String token() {
        if (token == null || Instant.now().isAfter(expiresAt)) {
            LinkedMultiValueMap<String, String> form = new LinkedMultiValueMap<>();
            form.add("grant_type", "client_credentials");
            form.add("client_id", props.clientId());
            form.add("client_secret", props.clientSecret());
            TokenResponse response = client.post()
                    .uri(props.tokenUri())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(TokenResponse.class);
            if (response == null || response.accessToken() == null) {
                throw new IllegalStateException("Không lấy được token dịch vụ");
            }
            token = response.accessToken();
            expiresAt = Instant.now().plusSeconds(Math.max(0, response.expiresIn() - SAFETY_MARGIN_SECONDS));
        }
        return token;
    }

    record TokenResponse(@JsonProperty("access_token") String accessToken,
            @JsonProperty("expires_in") long expiresIn) {
    }
}
