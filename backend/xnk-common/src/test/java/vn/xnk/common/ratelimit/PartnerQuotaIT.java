package vn.xnk.common.ratelimit;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextCache;
import vn.xnk.common.security.Realm;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestApplication;

/**
 * FR-034: hạn mức ngày theo đối tác. Vượt hạn mức trả 429 kèm Retry-After; mọi tài khoản của cùng một đối tác dùng
 * chung hạn mức; đối tác khác có hạn mức riêng; người dùng nội bộ không bị nhóm này giới hạn.
 */
@SpringBootTest(classes = TestApplication.class, properties = {
        "xnk.rate-limit.rules[0].name=partner-daily",
        "xnk.rate-limit.rules[0].path-pattern=/test/partner-quota",
        "xnk.rate-limit.rules[0].capacity=2",
        "xnk.rate-limit.rules[0].window=PT24H",
        "xnk.rate-limit.rules[0].key=PARTNER",
        "xnk.access-context.listener.enabled=false",
        "spring.kafka.listener.auto-startup=false"})
@AutoConfigureMockMvc
@Import(PartnerQuotaIT.QuotaController.class)
class PartnerQuotaIT {

    private static final Map<String, AccessContext> CONTEXTS = new ConcurrentHashMap<>();

    @MockitoBean
    private AccessContextCache accessContextCache;

    @Autowired
    private MockMvc mvc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        InfraContainers.registerPostgresAndRedis(registry);
    }

    @BeforeEach
    void stubContexts() {
        when(accessContextCache.get(anyString())).thenAnswer(inv -> CONTEXTS.get(inv.<String>getArgument(0)));
    }

    @Test
    void partnerOverDailyQuotaGets429WithRetryAfter() throws Exception {
        UUID partnerA = UUID.randomUUID();
        String sub = register(partnerContext(partnerA));

        for (int i = 0; i < 2; i++) {
            mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(sub))))
                    .andExpect(status().isOk());
        }
        mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(sub))))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(header().string("X-RateLimit-Remaining", "0"))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }

    @Test
    void quotaIsSharedByAllAccountsOfOnePartner() throws Exception {
        UUID partnerA = UUID.randomUUID();
        String first = register(partnerContext(partnerA));
        String second = register(partnerContext(partnerA));

        mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(first))))
                .andExpect(status().isOk());
        mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(second))))
                .andExpect(status().isOk());
        mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(first))))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void anotherPartnerHasItsOwnQuota() throws Exception {
        String exhausted = register(partnerContext(UUID.randomUUID()));
        for (int i = 0; i < 2; i++) {
            mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(exhausted))));
        }
        mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(exhausted))))
                .andExpect(status().isTooManyRequests());

        String other = register(partnerContext(UUID.randomUUID()));
        mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(other))))
                .andExpect(status().isOk());
    }

    @Test
    void internalUsersAreNotLimitedByPartnerQuota() throws Exception {
        String internal = register(new AccessContext(UUID.randomUUID(), "sub-" + UUID.randomUUID(),
                Realm.INTERNAL, Set.of(), Set.of(UUID.randomUUID()), Set.of(), Set.of(), Map.of()));

        for (int i = 0; i < 5; i++) {
            mvc.perform(get("/test/partner-quota").with(jwt().jwt(j -> j.subject(internal))))
                    .andExpect(status().isOk());
        }
    }

    private static AccessContext partnerContext(UUID partnerId) {
        return new AccessContext(UUID.randomUUID(), "sub-" + UUID.randomUUID(), Realm.PARTNER, Set.of(), Set.of(),
                Set.of(partnerId), Set.of(), Map.of());
    }

    private static String register(AccessContext ctx) {
        CONTEXTS.put(ctx.keycloakSub(), ctx);
        return ctx.keycloakSub();
    }

    @RestController
    static class QuotaController {

        @GetMapping("/test/partner-quota")
        String quota() {
            return "ok";
        }
    }
}
