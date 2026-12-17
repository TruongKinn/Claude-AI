package vn.xnk.common.security;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cấu hình bảo mật chung.
 *
 * @param issuers        hai issuer được chấp nhận: xnk-internal và xnk-partner (R6)
 * @param masterBaseUrl  địa chỉ master-service để lấy AccessContext (R7)
 * @param tokenUri       endpoint token Keycloak cho client credentials của service (trống nếu không gọi nội bộ)
 */
@ConfigurationProperties("xnk.security")
public record XnkSecurityProperties(
        List<Issuer> issuers,
        String masterBaseUrl,
        String tokenUri,
        String clientId,
        String clientSecret) {

    public XnkSecurityProperties {
        issuers = issuers == null ? List.of() : List.copyOf(issuers);
    }

    public record Issuer(String issuerUri, String jwkSetUri) {
    }
}
