package vn.xnk.master.support;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Date;

/**
 * JWT giả lập cho hai realm, có claim {@code azp} để kiểm token dịch vụ nội bộ. Khóa công khai được phục vụ qua
 * JWKS HTTP cục bộ để resource server kiểm chữ ký thật.
 */
public final class MasterTestTokens implements AutoCloseable {

    public static final String INTERNAL_ISSUER = "https://keycloak.test/realms/xnk-internal";
    public static final String PARTNER_ISSUER = "https://keycloak.test/realms/xnk-partner";

    private final RSAKey key;
    private final HttpServer jwks;

    public MasterTestTokens() throws Exception {
        this.key = new RSAKeyGenerator(2048).keyID("xnk-master-test-key").generate();
        byte[] jwkSet = ("{\"keys\":[" + key.toPublicJWK().toJSONString() + "]}").getBytes(StandardCharsets.UTF_8);
        this.jwks = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        jwks.createContext("/jwks", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, jwkSet.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(jwkSet);
            }
        });
        jwks.start();
    }

    public String jwkSetUri() {
        return "http://localhost:" + jwks.getAddress().getPort() + "/jwks";
    }

    /** Token của người dùng: {@code azp} là client web. */
    public String user(String issuer, String sub) {
        return issue(issuer, sub, "xnk-web");
    }

    /** Token client-credentials của một service nội bộ. */
    public String service(String azp) {
        return issue(INTERNAL_ISSUER, "service-account-" + azp, azp);
    }

    public String issue(String issuer, String sub, String azp) {
        try {
            JWTClaimsSet claims = new JWTClaimsSet.Builder()
                    .issuer(issuer)
                    .subject(sub)
                    .claim("azp", azp)
                    .issueTime(new Date())
                    .expirationTime(new Date(System.currentTimeMillis() + 600_000))
                    .build();
            SignedJWT jwt = new SignedJWT(
                    new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(), claims);
            jwt.sign(new RSASSASigner(key));
            return jwt.serialize();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    @Override
    public void close() throws IOException {
        jwks.stop(0);
    }
}
