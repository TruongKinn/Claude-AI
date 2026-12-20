package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock.Text;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.StopReason;
import vn.xnk.platform.support.AbstractPlatformIT;

/** POST /api/platform/v1/assistant/chat: xác thực, phân quyền, validate, giới hạn tần suất và audit thật qua outbox. */
class AssistantControllerIT extends AbstractPlatformIT {

    private static final String URL = "/api/platform/v1/assistant/chat";

    @MockitoBean
    private ModelClient model;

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
