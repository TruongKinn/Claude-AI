package vn.xnk.common.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestApplication;

/** Bucket4j với Redis (R23): vượt ngưỡng trả 429, kèm Retry-After và X-RateLimit-Remaining. */
@SpringBootTest(classes = TestApplication.class, properties = {
        "xnk.rate-limit.rules[0].name=limited",
        "xnk.rate-limit.rules[0].path-pattern=/test/limited",
        "xnk.rate-limit.rules[0].capacity=3",
        "xnk.rate-limit.rules[0].window=PT1M",
        "xnk.rate-limit.rules[0].key=USER",
        "xnk.access-context.listener.enabled=false",
        "spring.kafka.listener.auto-startup=false"})
@AutoConfigureMockMvc
@Import(RateLimitFilterIT.LimitedController.class)
class RateLimitFilterIT {

    @Autowired
    private MockMvc mvc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        InfraContainers.registerPostgresAndRedis(registry);
    }

    @Test
    void requestsOverCapacityAreRejectedWith429AndRetryAfter() throws Exception {
        String sub = UUID.randomUUID().toString();

        for (int i = 3; i >= 1; i--) {
            mvc.perform(get("/test/limited").with(jwt().jwt(j -> j.subject(sub))))
                    .andExpect(status().isOk())
                    .andExpect(header().string("X-RateLimit-Limit", "3"))
                    .andExpect(header().string("X-RateLimit-Remaining", String.valueOf(i - 1)));
        }

        mvc.perform(get("/test/limited").with(jwt().jwt(j -> j.subject(sub))))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(header().string("X-RateLimit-Remaining", "0"))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }

    @Test
    void limitIsPerUser() throws Exception {
        String busy = UUID.randomUUID().toString();
        for (int i = 0; i < 3; i++) {
            mvc.perform(get("/test/limited").with(jwt().jwt(j -> j.subject(busy))));
        }
        mvc.perform(get("/test/limited").with(jwt().jwt(j -> j.subject(busy))))
                .andExpect(status().isTooManyRequests());

        mvc.perform(get("/test/limited").with(jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))))
                .andExpect(status().isOk());
    }

    /** Spring MVC so đường dẫn đã giải mã, nên viết %-encoding một ký tự không được thoát giới hạn. */
    @Test
    void percentEncodedPathCountsAgainstTheSameLimit() throws Exception {
        String sub = UUID.randomUUID().toString();
        for (String path : new String[] {"/test/limited", "/test/%6Cimited", "/%74est/limite%64"}) {
            mvc.perform(get(URI.create(path)).with(jwt().jwt(j -> j.subject(sub))))
                    .andExpect(status().isOk())
                    .andExpect(header().string("X-RateLimit-Limit", "3"));
        }
        for (String path : new String[] {"/test/%6cimited", "/test/limited"}) {
            mvc.perform(get(URI.create(path)).with(jwt().jwt(j -> j.subject(sub))))
                    .andExpect(status().isTooManyRequests());
        }
    }

    @RestController
    static class LimitedController {

        @GetMapping("/test/limited")
        String limited() {
            return "ok";
        }
    }
}
