package vn.xnk.common.security;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.testsupport.TestApplication;
import vn.xnk.common.testsupport.TestTokens;

/**
 * Chuỗi bảo mật hai issuer (R6, FR-002, FR-003): token sai issuer bị 401, thiếu permission bị 403,
 * có permission được 200, health mở không cần token.
 */
@SpringBootTest(classes = TestApplication.class, properties = {
        "xnk.access-context.listener.enabled=false",
        "spring.kafka.listener.auto-startup=false"})
@AutoConfigureMockMvc
@Import(SecurityConfigIT.SecuredProbe.class)
class SecurityConfigIT {

    private static TestTokens tokens;

    @MockitoBean
    AccessContextResolver resolver;

    @Autowired
    private MockMvc mvc;

    @BeforeAll
    static void startTokens() throws Exception {
        tokens = new TestTokens();
    }

    @AfterAll
    static void stopTokens() throws Exception {
        tokens.close();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        vn.xnk.common.testsupport.InfraContainers.registerPostgresAndRedis(registry);
        registry.add("xnk.security.issuers[0].issuer-uri", () -> TestTokens.INTERNAL_ISSUER);
        registry.add("xnk.security.issuers[0].jwk-set-uri", () -> tokens.jwkSetUri());
        registry.add("xnk.security.issuers[1].issuer-uri", () -> TestTokens.PARTNER_ISSUER);
        registry.add("xnk.security.issuers[1].jwk-set-uri", () -> tokens.jwkSetUri());
    }

    @Test
    void healthIsOpenWithoutToken() throws Exception {
        mvc.perform(get("/actuator/health/liveness")).andExpect(status().isOk());
    }

    @Test
    void missingTokenIsUnauthorized() throws Exception {
        mvc.perform(get("/probe/secured")).andExpect(status().isUnauthorized());
    }

    @Test
    void tokenFromUnknownIssuerIsUnauthorized() throws Exception {
        String token = tokens.issue("https://evil.example/realms/other", "user-1");
        mvc.perform(get("/probe/secured").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void validTokenWithoutPermissionIsForbidden() throws Exception {
        when(resolver.current()).thenReturn(context(Set.of("order:create")));
        String token = tokens.issue(TestTokens.INTERNAL_ISSUER, "user-2");
        mvc.perform(get("/probe/secured").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void validTokenFromSecondIssuerWithPermissionIsAllowed() throws Exception {
        when(resolver.current()).thenReturn(context(Set.of("order:read")));
        String token = tokens.issue(TestTokens.PARTNER_ISSUER, "partner-user");
        mvc.perform(get("/probe/secured").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    private static AccessContext context(Set<String> permissions) {
        return new AccessContext(UUID.randomUUID(), "sub", Realm.INTERNAL, permissions,
                Set.of(UUID.randomUUID()), Set.of(), Set.of(), java.util.Map.of());
    }

    @RestController
    static class SecuredProbe {

        @GetMapping("/probe/secured")
        @RequiresPermission("order:read")
        String secured() {
            return "ok";
        }
    }
}
