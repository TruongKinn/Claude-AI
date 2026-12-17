package vn.xnk.common.web;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.security.access.AccessDeniedException;

/** RFC 9457: mã lỗi ổn định, thông báo theo Accept-Language, traceId, không lộ chi tiết lỗi hệ thống. */
class ProblemDetailsAdviceTest {

    private static final String TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.standaloneSetup(new FailingController())
                .setControllerAdvice(new ProblemDetailsAdvice(MessageConfig.messageSource()))
                .setLocaleResolver(MessageConfig.localeResolver())
                .build();
        MDC.put("traceId", TRACE_ID);
    }

    @AfterEach
    void tearDown() {
        MDC.clear();
    }

    @Test
    void apiExceptionIsRenderedAsProblemJsonWithStableCode() throws Exception {
        mvc.perform(get("/test/scope-denied").header("Accept-Language", "vi"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(header().string("Content-Type", containsString("application/problem+json")))
                .andExpect(jsonPath("$.status").value(422))
                .andExpect(jsonPath("$.code").value("SCOPE_CURRENCY_DENIED"))
                .andExpect(jsonPath("$.title").value("Dữ liệu không hợp lệ"))
                .andExpect(jsonPath("$.detail").value("Đồng tiền JPY không nằm trong phạm vi của người dùng"))
                .andExpect(jsonPath("$.instance").value("/test/scope-denied"))
                .andExpect(jsonPath("$.traceId").value(TRACE_ID))
                .andExpect(jsonPath("$.errors", hasSize(1)))
                .andExpect(jsonPath("$.errors[0].field").value("currency"))
                .andExpect(jsonPath("$.errors[0].code").value("SCOPE_CURRENCY_DENIED"));
    }

    @Test
    void titleFollowsEnglishAcceptLanguage() throws Exception {
        mvc.perform(get("/test/scope-denied").header("Accept-Language", "en"))
                .andExpect(jsonPath("$.title").value("Invalid data"));
    }

    @Test
    void unknownLocaleFallsBackToVietnamese() throws Exception {
        mvc.perform(get("/test/scope-denied").header("Accept-Language", "fr"))
                .andExpect(jsonPath("$.title").value("Dữ liệu không hợp lệ"));
    }

    @Test
    void bodyValidationFailureBecomesValidationErrorWithFieldList() throws Exception {
        mvc.perform(post("/test/validate").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors[0].field").value("name"));
    }

    @Test
    void accessDeniedIsForbiddenWithoutLeakingDetails() throws Exception {
        mvc.perform(get("/test/forbidden"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void unexpectedErrorIsInternalAndHidesStackTrace() throws Exception {
        mvc.perform(get("/test/boom"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(content().string(not(containsString("secret database password"))))
                .andExpect(content().string(not(containsString("IllegalStateException"))));
    }

    @Test
    void malformedJsonIsBadRequest() throws Exception {
        mvc.perform(post("/test/validate").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @RestController
    static class FailingController {

        @GetMapping("/test/scope-denied")
        String scopeDenied() {
            throw new ApiException(ErrorCode.SCOPE_CURRENCY_DENIED,
                    "Đồng tiền JPY không nằm trong phạm vi của người dùng")
                    .withFieldError("currency", "Không được phép");
        }

        @PostMapping(value = "/test/validate", consumes = MediaType.APPLICATION_JSON_VALUE)
        String validate(@Valid @RequestBody Payload payload) {
            return "ok";
        }

        @GetMapping("/test/forbidden")
        String forbidden() {
            throw new AccessDeniedException("internal detail");
        }

        @GetMapping("/test/boom")
        String boom() {
            throw new IllegalStateException("secret database password=abc");
        }
    }

    record Payload(@NotBlank String name) {
    }
}
