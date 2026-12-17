package vn.xnk.common.idempotency;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.common.testsupport.TestApplication;

/** Idempotency-Key (R17, api-conventions mục 5): lặp lại trả kết quả cũ, khác nội dung thì 422. */
@SpringBootTest(classes = TestApplication.class, properties = {
        "xnk.idempotency.required-paths=/test/orders",
        "xnk.access-context.listener.enabled=false",
        "spring.kafka.listener.auto-startup=false"})
@AutoConfigureMockMvc
@Import(IdempotencyFilterIT.OrderController.class)
class IdempotencyFilterIT {

    static final AtomicInteger CREATES = new AtomicInteger();

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcTemplate jdbc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        InfraContainers.registerPostgresAndRedis(registry);
    }

    @BeforeEach
    void reset() {
        CREATES.set(0);
        jdbc.update("DELETE FROM idempotency_key");
    }

    @Test
    void firstRequestCreatesAndStoresResponse() throws Exception {
        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                        .header("Idempotency-Key", "k-1")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"no\":\"O-1\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.n").value(1));

        assertThat(CREATES.get()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM idempotency_key WHERE response IS NOT NULL", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void sameKeyAndSameBodyReplaysStoredResponse() throws Exception {
        String body = "{\"no\":\"O-2\"}";
        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                .header("Idempotency-Key", "k-2").contentType(MediaType.APPLICATION_JSON).content(body));

        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                        .header("Idempotency-Key", "k-2")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotency-Replayed", "true"))
                .andExpect(jsonPath("$.n").value(1));

        assertThat(CREATES.get()).isEqualTo(1);
    }

    @Test
    void sameKeyWithDifferentBodyIsRejectedWith422() throws Exception {
        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                .header("Idempotency-Key", "k-3").contentType(MediaType.APPLICATION_JSON).content("{\"no\":\"A\"}"));

        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                        .header("Idempotency-Key", "k-3")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"no\":\"B\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));

        assertThat(CREATES.get()).isEqualTo(1);
    }

    @Test
    void keyIsScopedPerUser() throws Exception {
        String body = "{\"no\":\"O-4\"}";
        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                .header("Idempotency-Key", "k-4").contentType(MediaType.APPLICATION_JSON).content(body));
        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-b")))
                .header("Idempotency-Key", "k-4").contentType(MediaType.APPLICATION_JSON).content(body));

        assertThat(CREATES.get()).isEqualTo(2);
    }

    @Test
    void expiredKeyIsNotReplayed() throws Exception {
        String body = "{\"no\":\"O-5\"}";
        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                .header("Idempotency-Key", "k-5").contentType(MediaType.APPLICATION_JSON).content(body));
        jdbc.update("UPDATE idempotency_key SET expires_at = now() - interval '1 second'");

        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                        .header("Idempotency-Key", "k-5")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated());

        assertThat(CREATES.get()).isEqualTo(2);
    }

    @Test
    void serverErrorIsNotStoredSoRetryCanRun() throws Exception {
        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                .header("Idempotency-Key", "k-6").contentType(MediaType.APPLICATION_JSON).content("{\"fail\":true}"));

        assertThat(jdbc.queryForObject("SELECT count(*) FROM idempotency_key", Integer.class)).isZero();
    }

    @Test
    void missingKeyOnRequiredPathIsBadRequest() throws Exception {
        mvc.perform(post("/test/orders").with(jwt().jwt(j -> j.subject("user-a")))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"no\":\"O-7\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REQUIRED"));
    }

    @RestController
    static class OrderController {

        @PostMapping("/test/orders")
        ResponseEntity<Map<String, Object>> create(@RequestBody Map<String, Object> body) {
            if (Boolean.TRUE.equals(body.get("fail"))) {
                throw new IllegalStateException("lỗi giả lập");
            }
            int n = CREATES.incrementAndGet();
            return ResponseEntity.status(201).body(Map.of("n", n, "no", body.getOrDefault("no", "")));
        }
    }
}
