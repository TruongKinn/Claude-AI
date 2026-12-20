package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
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
import vn.xnk.platform.assistant.ModelTypes.ContentBlock.ToolUse;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.StopReason;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * Soạn nháp đơn qua chat HTTP thật: chỉ có GET sang service đích (DownstreamClient không có phương thức ghi), không
 * có bảng orders/order_lines để ghi ở DB này, audit không chứa dòng hàng/giá, và từ chối đọc hợp đồng thì không có nháp.
 */
@TestPropertySource(properties = "xnk.assistant.gemini-api-key=")
class DraftOrderNoWriteIT extends AbstractPlatformIT {

    private static final String URL = "/api/platform/v1/assistant/chat";
    private static final String QTY_MARKER = "7771234";
    private static final String PRICE_MARKER = "9988.7655";

    @MockitoBean(name = "anthropicModelClient")
    private AnthropicModelClient model;

    @MockitoBean
    private DownstreamClient downstream;

    @BeforeEach
    void setUp() {
        reset(downstream);
        when(model.id()).thenReturn("claude");
        when(model.label()).thenReturn("Claude");
        when(model.modelName()).thenReturn("claude-test-model");
        when(model.configured()).thenReturn(true);
    }

    private String internalWith(Set<String> permissions) {
        String sub = "sub-draft-" + Ids.newUuidV7();
        grant(sub, internalUser(Ids.newUuidV7(), sub, permissions, Set.of(Ids.newUuidV7())));
        return bearer(sub);
    }

    private MvcResult chat(String question, String authorization) throws Exception {
        String body = "{\"messages\":[{\"role\":\"user\",\"content\":\"" + question + "\"}]}";
        return call(MockMvcRequestBuilders.post(URL).contentType(MediaType.APPLICATION_JSON).content(body),
                authorization);
    }

    private void modelDraftsThenAnswers() {
        String input = "{\"contractNo\":\"HD-IT-1\",\"lines\":[{\"productId\":\"" + UUID.randomUUID()
                + "\",\"quantity\":\"" + QTY_MARKER + "\",\"unitPrice\":\"" + PRICE_MARKER + "\"}]}";
        when(model.complete(anyString(), anyList(), anyList())).thenReturn(
                new ModelReply(List.of(new ToolUse("t1", "draft_order", JSON.readTree(input))), StopReason.TOOL_USE),
                new ModelReply(List.of(new Text("Đã soạn nháp")), StopReason.END_TURN));
    }

    @Test
    void draftIsReturnedWithOnlyGetCallsAndNoLineContentsInAudit() throws Exception {
        String contract = "{\"id\":\"" + UUID.randomUUID() + "\",\"no\":\"HD-IT-1\",\"partnerId\":\"" + UUID.randomUUID()
                + "\",\"branchId\":\"" + UUID.randomUUID() + "\",\"direction\":\"EXPORT\",\"currency\":\"USD\","
                + "\"status\":\"APPROVED\",\"signedDate\":\"2026-01-05\"}";
        when(downstream.get(anyString(), anyString(), anyMap(), anyString()))
                .thenReturn("{\"items\":[" + contract + "],\"nextCursor\":null}");
        modelDraftsThenAnswers();
        String marker = "draft-it-" + UUID.randomUUID();

        MvcResult result = chat(marker, internalWith(Set.of("report:view")));

        assertStatus(result, 200);
        JsonNode json = JSON.readTree(result.getResponse().getContentAsString());
        assertThat(json.path("draft").path("contractNo").asString()).isEqualTo("HD-IT-1");
        assertThat(json.path("draft").path("lines").get(0).path("quantity").asString()).isEqualTo(QTY_MARKER);
        assertThat(json.path("draft").path("missingFields")).isEmpty();
        assertThat(json.path("toolCalls").get(0).path("ok").asBoolean()).isTrue();

        // Chỉ có phương thức đọc: mọi tương tác với service đích đều là get.
        assertThat(mockingDetails(downstream).getInvocations()).isNotEmpty()
                .allMatch(i -> i.getMethod().getName().equals("get"));

        // Audit có ghi lần gọi nhưng không chứa số lượng hay giá.
        assertThat(count("SELECT count(*) FROM outbox_event WHERE payload::text LIKE ?", "%" + marker + "%"))
                .isEqualTo(1);
        assertThat(count("SELECT count(*) FROM outbox_event WHERE payload::text LIKE ? OR payload::text LIKE ?",
                "%" + QTY_MARKER + "%", "%" + PRICE_MARKER + "%")).isZero();
    }

    @Test
    void deniedContractReadYieldsNoDraft() throws Exception {
        when(downstream.get(anyString(), anyString(), anyMap(), anyString()))
                .thenThrow(new DownstreamDeniedException(403));
        modelDraftsThenAnswers();

        MvcResult result = chat("draft-denied-" + UUID.randomUUID(), internalWith(Set.of("report:view")));

        assertStatus(result, 200);
        JsonNode json = JSON.readTree(result.getResponse().getContentAsString());
        assertThat(json.has("draft")).isFalse();
        assertThat(json.path("toolCalls").get(0).path("ok").asBoolean()).isFalse();
    }

    @Test
    void callerWithoutAssistantPermissionIs403AndNothingIsRead() throws Exception {
        modelDraftsThenAnswers();

        assertStatus(chat("tạo đơn", internalWith(Set.of())), 403);

        verify(model, never()).complete(anyString(), anyList(), anyList());
        verify(downstream, never()).get(any(), any(), any(), any());
    }
}
