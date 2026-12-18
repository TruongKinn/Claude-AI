package vn.xnk.common.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestApplication;

/**
 * Header bảo mật (HSTS, CSP, X-Content-Type-Options, Referrer-Policy) đi kèm mọi phản hồi, kể cả 401. CORS chỉ cho
 * phép đúng hai origin của frontend (noibo.localhost, doitac.localhost); origin khác không nhận
 * {@code Access-Control-Allow-Origin}, và không bao giờ trả về {@code *}.
 */
@SpringBootTest(classes = TestApplication.class, properties = {
        "xnk.access-context.listener.enabled=false",
        "spring.kafka.listener.auto-startup=false"})
@AutoConfigureMockMvc
class SecurityHeadersIT {

    private static final String NOIBO = "https://noibo.localhost";
    private static final String DOITAC = "https://doitac.localhost";
    private static final String EVIL = "https://evil.example";
    private static final String HEALTH = "/actuator/health/liveness";
    private static final String API = "/api/master/v1/partners";

    @Autowired
    private MockMvc mvc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        InfraContainers.registerPostgresAndRedis(registry);
    }

    @Test
    void successfulResponsesCarryTheSecurityHeaders() throws Exception {
        mvc.perform(get(HEALTH))
                .andExpect(status().isOk())
                .andExpect(header().string("Strict-Transport-Security", "max-age=31536000"))
                .andExpect(header().string("Content-Security-Policy",
                        "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"));
    }

    @Test
    void rejectedResponsesCarryTheSecurityHeaders() throws Exception {
        mvc.perform(get(API))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().exists("Content-Security-Policy"))
                .andExpect(header().exists("Strict-Transport-Security"))
                .andExpect(header().exists("Referrer-Policy"));
    }

    @Test
    void preflightFromNoiboOriginIsAllowed() throws Exception {
        mvc.perform(preflight(API, NOIBO, "PATCH"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, NOIBO));
    }

    @Test
    void preflightFromDoitacOriginIsAllowed() throws Exception {
        mvc.perform(preflight(API, DOITAC, "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, DOITAC));
    }

    @Test
    void preflightFromAnotherOriginIsRejected() throws Exception {
        mvc.perform(preflight(API, EVIL, "PATCH"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    @Test
    void actualRequestFromAnotherOriginGetsNoAllowOriginHeader() throws Exception {
        mvc.perform(get(HEALTH).header(HttpHeaders.ORIGIN, EVIL))
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    @Test
    void actualRequestFromAllowedOriginIsEchoedNotWildcarded() throws Exception {
        mvc.perform(get(HEALTH).header(HttpHeaders.ORIGIN, DOITAC))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, DOITAC));
    }

    private static RequestBuilder preflight(String path, String origin,
            String method) {
        return options(path)
                .header(HttpHeaders.ORIGIN, origin)
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, method)
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,if-match,idempotency-key");
    }
}
