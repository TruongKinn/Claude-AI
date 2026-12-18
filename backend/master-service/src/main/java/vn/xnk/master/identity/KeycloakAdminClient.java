package vn.xnk.master.identity;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import vn.xnk.master.config.MasterProperties;

/**
 * Tạo tài khoản trong đúng realm (FR-001, R6) qua Keycloak Admin REST API. Backend không nhận hay lưu mật khẩu:
 * người dùng tự đặt mật khẩu qua email (UPDATE_PASSWORD). {@link #createAccountWithPassword} chỉ dành cho seed
 * ở môi trường phát triển.
 */
@Component
public class KeycloakAdminClient {

    private static final String MASTER_REALM = "master";
    private static final ParameterizedTypeReference<Map<String, Object>> MAP =
            new ParameterizedTypeReference<>() { };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> MAP_LIST =
            new ParameterizedTypeReference<>() { };

    private final RestClient rest;
    private final MasterProperties.Keycloak props;

    public KeycloakAdminClient(RestClient.Builder builder, MasterProperties properties) {
        this.props = properties.keycloak();
        this.rest = builder.baseUrl(props.baseUrl()).build();
    }

    /** Tạo tài khoản và gửi email đặt mật khẩu. Trả về {@code sub} (id Keycloak). */
    public String createAccount(String realm, String email, String fullName) {
        String token = adminToken();
        String sub = createUser(token, realm, email, email, fullName, null);
        rest.put()
                .uri("/admin/realms/{realm}/users/{id}/execute-actions-email", realm, sub)
                .headers(h -> h.setBearerAuth(token))
                .contentType(MediaType.APPLICATION_JSON)
                .body(List.of("UPDATE_PASSWORD"))
                .retrieve()
                .toBodilessEntity();
        return sub;
    }

    /** Chỉ dùng cho seed phát triển: mật khẩu do biến môi trường cung cấp, không ghi vào log hay DB. */
    public String createAccountWithPassword(String realm, String username, String email, String fullName,
            String password) {
        return createUser(adminToken(), realm, username, email, fullName, password);
    }

    public Optional<String> findSubByUsername(String realm, String username) {
        String token = adminToken();
        List<Map<String, Object>> found = rest.get()
                .uri(uri -> uri.path("/admin/realms/{realm}/users")
                        .queryParam("username", username)
                        .queryParam("exact", true)
                        .build(realm))
                .headers(h -> h.setBearerAuth(token))
                .retrieve()
                .body(MAP_LIST);
        return found == null || found.isEmpty() ? Optional.empty()
                : Optional.of(String.valueOf(found.get(0).get("id")));
    }

    private String createUser(String token, String realm, String username, String email, String fullName,
            String password) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("username", username);
        body.put("email", email);
        body.put("firstName", fullName);
        body.put("enabled", true);
        body.put("emailVerified", true);
        if (password != null) {
            body.put("credentials", List.of(Map.of("type", "password", "value", password, "temporary", false)));
        }
        var response = rest.post()
                .uri("/admin/realms/{realm}/users", realm)
                .headers(h -> h.setBearerAuth(token))
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .toBodilessEntity();
        URI location = response.getHeaders().getLocation();
        if (location == null) {
            throw new IllegalStateException("Keycloak không trả Location khi tạo người dùng");
        }
        String path = location.getPath();
        return path.substring(path.lastIndexOf('/') + 1);
    }

    private String adminToken() {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "client_credentials");
        form.add("client_id", props.adminClientId());
        form.add("client_secret", props.adminClientSecret());
        Map<String, Object> body = rest.post()
                .uri("/realms/{realm}/protocol/openid-connect/token", MASTER_REALM)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(MAP);
        Object token = body == null ? null : body.get("access_token");
        if (token == null) {
            throw new IllegalStateException("Không lấy được token quản trị Keycloak");
        }
        return token.toString();
    }
}
