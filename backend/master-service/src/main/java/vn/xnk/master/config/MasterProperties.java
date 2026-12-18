package vn.xnk.master.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cấu hình riêng của master-service. Khóa mã hóa và mật khẩu quản trị Keycloak không có giá trị mặc định
 * (fail fast khi thiếu biến môi trường).
 *
 * @param internalClients        {@code azp} của các service được gọi {@code /internal} (client credentials)
 * @param partnerEncryptionKey   khóa AES-256 (base64) cho cột mã hóa của đối tác (FR-032)
 * @param keycloak               cấu hình API quản trị Keycloak để tạo tài khoản (FR-001)
 */
@ConfigurationProperties("xnk.master")
public record MasterProperties(
        List<String> internalClients,
        String partnerEncryptionKey,
        Keycloak keycloak) {

    public MasterProperties {
        internalClients = internalClients == null ? List.of() : List.copyOf(internalClients);
    }

    /** Backend không lưu mật khẩu; client quản trị chỉ tạo tài khoản và gửi email đặt mật khẩu. */
    public record Keycloak(String baseUrl, String adminClientId, String adminClientSecret) {
    }
}
