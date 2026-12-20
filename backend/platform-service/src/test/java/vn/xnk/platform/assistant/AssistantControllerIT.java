package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock.Text;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.StopReason;
import vn.xnk.platform.support.AbstractPlatformIT;

/** POST /api/platform/v1/assistant/chat và GET /assistant/providers (chỉ có khóa Claude): xác thực, phân quyền, validate, giới hạn tần suất và audit thật qua outbox. */
@TestPropertySource(properties = "xnk.assistant.gemini-api-key=")
class AssistantControllerIT extends AbstractPlatformIT {

    private static final String URL = "/api/platform/v1/assistant/chat";

    private static final String PROVIDERS_URL = "/api/platform/v1/assistant/providers";

    // Thay bean Claude bằng mock đã cấu hình; Gemini là bean thật không có khóa (khóa rỗng).
    @MockitoBean(name = "anthropicModelClient")
    private AnthropicModelClient model;

    @BeforeEach
    void claudeConfigured() {
        when(model.id()).thenReturn("claude");
        when(model.label()).thenReturn("Claude");
        when(model.modelName()).thenReturn("claude-test-model");
        when(model.configured()).thenReturn(true);
    }

    private String internalWith(Set<String> permissions) {
        String sub = "sub-assistant-" + Ids.newUuidV7();
        grant(sub, internalUser(Ids.newUuidV7(), sub, permissions, Set.of(Ids.newUuidV7())));
        return bearer(sub);
    }

    private MvcResult chat(String body, String authorization) throws Exception {
        return call(MockMvcRequestBuilders.post(URL).contentType(MediaType.APPLICATION_JSON).content(body),
                authorization);
    }

    private static String body(String content) {
        return "{\"messages\":[{\"role\":\"user\",\"content\":\"" + content + "\"}]}";
    }

    private static String bodyWithProvider(String content, String provider) {
        return "{\"provider\":\"" + provider + "\",\"messages\":[{\"role\":\"user\",\"content\":\"" + content + "\"}]}";
    }

    private void modelReplies(String text) {
        when(model.complete(anyString(), anyList(), anyList()))
                .thenReturn(new ModelReply(List.of(new Text(text)), StopReason.END_TURN));
    }

    @Test
    void withoutTokenIs401() throws Exception {
        assertStatus(chat(body("xin chào"), null), 401);
    }

    @Test
    void partnerRealmIs403() throws Exception {
        String sub = "sub-assistant-partner-" + Ids.newUuidV7();
        grant(sub, partnerUser(Ids.newUuidV7(), sub, Set.of("report:view"), Ids.newUuidV7()));
        assertStatus(chat(body("xin chào"), partnerBearer(sub)), 403);
    }

    @Test
    void internalWithoutReportViewIs403() throws Exception {
        assertStatus(chat(body("xin chào"), internalWith(Set.of())), 403);
    }

    @Test
    void validRequestReturnsReplyAndWritesAuditThroughOutbox() throws Exception {
        modelReplies("Có 3 hợp đồng.");
        String question = "audit-marker-" + UUID.randomUUID();

        MvcResult result = chat(body(question), internalWith(Set.of("report:view")));

        assertStatus(result, 200);
        JsonNode json = JSON.readTree(result.getResponse().getContentAsString());
        assertThat(json.path("reply").asString()).isEqualTo("Có 3 hợp đồng.");
        assertThat(json.path("toolCalls").isArray()).isTrue();
        assertThat(json.path("toolCalls")).isEmpty();

        // AuditPublisher ghi outbox với Propagation.MANDATORY: dòng outbox chứng tỏ transaction thật đã chạy.
        assertThat(count("""
                SELECT count(*) FROM outbox_event
                WHERE topic = 'xnk.audit.v1' AND payload::text LIKE ? AND payload::text LIKE '%assistant.chat%'
                """, "%" + question + "%")).isEqualTo(1);
    }

    @Test
    void tokenIsNeverWrittenToAudit() throws Exception {
        modelReplies("ok");
        String authorization = internalWith(Set.of("report:view"));
        String question = "token-check-" + UUID.randomUUID();

        assertStatus(chat(body(question), authorization), 200);

        String rawToken = authorization.substring("Bearer ".length());
        assertThat(count("SELECT count(*) FROM outbox_event WHERE payload::text LIKE ?", "%" + rawToken + "%"))
                .isZero();
    }

    @Test
    void auditRecordsProviderAndModel() throws Exception {
        modelReplies("ok");
        String question = "provider-audit-" + UUID.randomUUID();

        MvcResult result = chat(body(question), internalWith(Set.of("report:view")));

        assertStatus(result, 200);
        assertThat(JSON.readTree(result.getResponse().getContentAsString()).path("provider").asString())
                .isEqualTo("claude");
        assertThat(count("""
                SELECT count(*) FROM outbox_event
                WHERE payload::text LIKE ? AND payload::text LIKE '%"provider": "claude"%'
                  AND payload::text LIKE '%"model": "claude-test-model"%'
                """, "%" + question + "%")).isEqualTo(1);
    }

    @Test
    void providerWithoutKeyIs400AndNeverCallsModel() throws Exception {
        MvcResult result = chat(bodyWithProvider("xin chào", "gemini"), internalWith(Set.of("report:view")));

        assertStatus(result, 400);
        verify(model, never()).complete(anyString(), anyList(), anyList());
    }

    @Test
    void unknownProviderIs400() throws Exception {
        assertStatus(chat(bodyWithProvider("xin chào", "gpt"), internalWith(Set.of("report:view"))), 400);
    }

    @Test
    void explicitClaudeProviderIsAccepted() throws Exception {
        modelReplies("ok");
        MvcResult result = chat(bodyWithProvider("xin chào", "claude"), internalWith(Set.of("report:view")));
        assertStatus(result, 200);
        assertThat(JSON.readTree(result.getResponse().getContentAsString()).path("provider").asString())
                .isEqualTo("claude");
    }

    @Test
    void providersWithoutTokenIs401() throws Exception {
        assertStatus(call(MockMvcRequestBuilders.get(PROVIDERS_URL), null), 401);
    }

    @Test
    void providersForPartnerIs403() throws Exception {
        String sub = "sub-assistant-partner-" + Ids.newUuidV7();
        grant(sub, partnerUser(Ids.newUuidV7(), sub, Set.of("report:view"), Ids.newUuidV7()));
        assertStatus(call(MockMvcRequestBuilders.get(PROVIDERS_URL), partnerBearer(sub)), 403);
    }

    @Test
    void providersWithoutReportViewIs403() throws Exception {
        assertStatus(call(MockMvcRequestBuilders.get(PROVIDERS_URL), internalWith(Set.of())), 403);
    }

    @Test
    void providersListsClaudeAvailableAndGeminiUnavailable() throws Exception {
        MvcResult result = call(MockMvcRequestBuilders.get(PROVIDERS_URL), internalWith(Set.of("report:view")));

        assertStatus(result, 200);
        JsonNode json = JSON.readTree(result.getResponse().getContentAsString());
        assertThat(json.path("defaultProvider").asString()).isEqualTo("claude");
        JsonNode list = json.path("providers");
        assertThat(list).hasSize(2);
        assertThat(list.get(0).path("id").asString()).isEqualTo("claude");
        assertThat(list.get(0).path("available").asBoolean()).isTrue();
        assertThat(list.get(0).path("model").asString()).isEqualTo("claude-test-model");
        assertThat(list.get(1).path("id").asString()).isEqualTo("gemini");
        assertThat(list.get(1).path("available").asBoolean()).isFalse();
        assertThat(result.getResponse().getContentAsString()).doesNotContain("apiKey", "api-key");
    }

    @Test
    void tooLongMessageIs400() throws Exception {
        assertStatus(chat(body("a".repeat(5000)), internalWith(Set.of("report:view"))), 400);
    }

    @Test
    void emptyBodyIs400() throws Exception {
        assertStatus(chat("{}", internalWith(Set.of("report:view"))), 400);
    }

    @Test
    void malformedJsonIs400() throws Exception {
        assertStatus(chat("{not json", internalWith(Set.of("report:view"))), 400);
    }

    @Test
    void twentyFirstRequestWithinAMinuteIs429() throws Exception {
        modelReplies("ok");
        String authorization = internalWith(Set.of("report:view"));
        for (int i = 1; i <= 20; i++) {
            assertStatus(chat(body("câu " + i), authorization), 200);
        }
        MvcResult limited = chat(body("câu 21"), authorization);
        assertStatus(limited, 429);
        assertThat(limited.getResponse().getHeader("Retry-After")).isNotNull();
    }
}
