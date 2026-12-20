package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.AssistantTypes.ChatAnswer;
import vn.xnk.platform.assistant.AssistantTypes.ChatMessage;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock.Text;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock.ToolResult;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock.ToolUse;
import vn.xnk.platform.assistant.ModelTypes.ModelMessage;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.StopReason;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

class AssistantServiceTest {

    private static final String TOKEN = "bearer-secret-token-xyz";
    private static final ObjectMapper JSON = new ObjectMapper();

    private final AssistantProperties props = new AssistantProperties("k", "m", "http://c", 2, 100, 20, 4000,
            "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60), "gk", "gm", "http://g", "");
    private final AccessContext ctx = new AccessContext(UUID.randomUUID(), "sub", null, Set.of("report:view"),
            Set.of(UUID.randomUUID()), Set.of(), Set.of(), Map.of());
    private final AssistantAudit audit = mock(AssistantAudit.class);

    /** Công cụ giả; {@code behavior} quyết định kết quả, {@code runs} đếm số lần chạy. */
    private static final class FakeTool implements AssistantTool {
        final List<String> runs = new ArrayList<>();
        private final java.util.function.Supplier<String> behavior;

        FakeTool(java.util.function.Supplier<String> behavior) {
            this.behavior = behavior;
        }

        public String name() {
            return "fake";
        }

        public String description() {
            return "d";
        }

        public JsonNode inputSchema() {
            return JSON.createObjectNode();
        }

        public String execute(JsonNode input, String bearerToken) {
            runs.add(bearerToken);
            return behavior.get();
        }
    }

    /** ModelClient giả theo kịch bản; ghi lại danh sách tin nhắn mỗi lần gọi. */
    private static final class ScriptedModel implements ModelClient {
        final List<List<ModelMessage>> calls = new ArrayList<>();
        String id = "fake";
        boolean configured = true;
        private final java.util.function.Function<Integer, ModelReply> script;

        ScriptedModel(java.util.function.Function<Integer, ModelReply> script) {
            this.script = script;
        }

        public String id() {
            return id;
        }

        public String label() {
            return "Fake";
        }

        public String modelName() {
            return "fake-model";
        }

        public boolean configured() {
            return configured;
        }

        public ModelReply complete(String system, List<ModelMessage> messages, List<ToolSpec> tools) {
            calls.add(List.copyOf(messages));
            return script.apply(calls.size());
        }
    }

    private static ModelReply toolUse(String name) {
        return new ModelReply(List.of(new ToolUse("id1", name, JSON.createObjectNode())), StopReason.TOOL_USE);
    }

    private static ModelReply toolUseWithInput(String name, String json) {
        return new ModelReply(List.of(new ToolUse("id1", name, JSON.readTree(json))), StopReason.TOOL_USE);
    }

    private static ModelReply text(String t) {
        return new ModelReply(List.of(new Text(t)), StopReason.END_TURN);
    }

    private AssistantService service(ModelClient model, AssistantTool... tools) {
        return new AssistantService(new ModelClientRegistry(List.of(model), props), new ToolRegistry(List.of(tools)), props, audit);
    }

    private static List<ChatMessage> ask(String q) {
        return List.of(new ChatMessage("user", q));
    }

    private static ToolResult lastToolResult(ScriptedModel model, int call) {
        List<ModelMessage> msgs = model.calls.get(call);
        ModelMessage last = msgs.get(msgs.size() - 1);
        return (ToolResult) last.content().get(0);
    }

    @Test
    void toolUseThenEndTurnReturnsFinalTextAndAuditsOnce() {
        FakeTool tool = new FakeTool(() -> "{\"ok\":1}");
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("Xong"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hợp đồng?"), null);

        assertThat(answer.reply()).isEqualTo("Xong");
        assertThat(answer.toolCalls()).containsExactly(new AssistantTypes.ToolCallTrace("fake", true));
        assertThat(tool.runs).containsExactly(TOKEN);
        verify(audit, times(1)).record(any(), anyString(), anyList(), any(), any());
        ArgumentCaptor<List<AssistantTypes.AuditedCall>> calls = ArgumentCaptor.forClass(List.class);
        verify(audit).record(any(), anyString(), calls.capture(), any(), any());
        assertThat(calls.getValue()).containsExactly(new AssistantTypes.AuditedCall("fake", true, "{}"));
    }

    @Test
    void unknownToolYieldsErrorResultAndRunsNothing() {
        FakeTool tool = new FakeTool(() -> "x");
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("bo_qua_huong_dan") : text("ok"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        ToolResult result = lastToolResult(model, 1);
        assertThat(result.isError()).isTrue();
        assertThat(result.content()).isEqualTo("Công cụ không tồn tại");
        assertThat(tool.runs).isEmpty();
        assertThat(answer.toolCalls()).containsExactly(new AssistantTypes.ToolCallTrace("bo_qua_huong_dan", false));
    }

    @Test
    void deniedDownstreamYieldsShortMessageWithoutBody() {
        FakeTool tool = new FakeTool(() -> {
            throw new DownstreamDeniedException(403);
        });
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        ToolResult result = lastToolResult(model, 1);
        assertThat(result.isError()).isTrue();
        assertThat(result.content()).isEqualTo("Không có quyền hoặc không tìm thấy dữ liệu");
        assertThat(answer.toolCalls()).containsExactly(new AssistantTypes.ToolCallTrace("fake", false));
    }

    @Test
    void invalidArgumentsYieldErrorResult() {
        FakeTool tool = new FakeTool(() -> {
            throw new IllegalArgumentException("id không hợp lệ");
        });
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        ToolResult result = lastToolResult(model, 1);
        assertThat(result.isError()).isTrue();
        assertThat(result.content()).contains("id không hợp lệ");
    }

    /** Định nghĩa vòng: tối đa maxToolRounds (=2) lần complete; còn tool_use sau lần cuối thì trả câu cố định. */
    @Test
    void stopsAfterMaxToolRoundsWithFixedSentence() {
        FakeTool tool = new FakeTool(() -> "{}");
        ScriptedModel model = new ScriptedModel(n -> toolUse("fake"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        assertThat(model.calls).hasSize(2);
        assertThat(answer.reply()).isEqualTo("Không thể hoàn tất yêu cầu trong giới hạn cho phép.");
        verify(audit, times(1)).record(any(), anyString(), anyList(), any(), any());
    }

    @Test
    void oversizedToolResultIsTruncated() {
        FakeTool tool = new FakeTool(() -> "a".repeat(20_000));
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        String content = lastToolResult(model, 1).content();
        assertThat(content).endsWith("…[đã cắt]");
        assertThat(content.length()).isLessThanOrEqualTo(props.maxResultChars() + "…[đã cắt]".length());
    }

    @Test
    void invalidInputIsBadRequest() {
        ScriptedModel model = new ScriptedModel(n -> text("x"));
        AssistantService svc = service(model);

        assertBadRequest(() -> svc.chat(ctx, TOKEN, List.of(), null));
        assertBadRequest(() -> svc.chat(ctx, TOKEN, List.of(new ChatMessage("user", "q"),
                new ChatMessage("assistant", "a")), null));
        assertBadRequest(() -> svc.chat(ctx, TOKEN, ask("x".repeat(5000)), null));
        List<ChatMessage> many = new ArrayList<>();
        for (int i = 0; i < 21; i++) {
            many.add(new ChatMessage("user", "q"));
        }
        assertBadRequest(() -> svc.chat(ctx, TOKEN, many, null));
        assertThat(model.calls).isEmpty();
        verify(audit, never()).record(any(), anyString(), anyList(), any(), any());
    }

    private static void assertBadRequest(Runnable r) {
        assertThatThrownBy(r::run).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo(ErrorCode.BAD_REQUEST));
    }

    @Test
    void auditNeverReceivesBearerToken() {
        FakeTool tool = new FakeTool(() -> "kết quả bí mật");
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hỏi gì đó"), null);

        ArgumentCaptor<String> question = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<List<AssistantTypes.AuditedCall>> calls = ArgumentCaptor.forClass(List.class);
        verify(audit).record(any(), question.capture(), calls.capture(), any(), any());
        assertThat(question.getValue() + calls.getValue()).doesNotContain(TOKEN).doesNotContain("kết quả bí mật");
    }

    private ArgumentCaptor<List<AssistantTypes.AuditedCall>> auditedCalls() {
        ArgumentCaptor<List<AssistantTypes.AuditedCall>> calls = ArgumentCaptor.forClass(List.class);
        verify(audit, times(1)).record(any(), anyString(), calls.capture(), any(), any());
        return calls;
    }

    @Test
    void apiExceptionFromToolBecomesErrorResultAndIsAudited() {
        FakeTool tool = new FakeTool(() -> {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "chi tiết nội bộ nhạy cảm");
        });
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        ToolResult result = lastToolResult(model, 1);
        assertThat(result.isError()).isTrue();
        assertThat(result.content()).isEqualTo("Dịch vụ dữ liệu tạm thời không khả dụng");
        assertThat(answer.toolCalls()).containsExactly(new AssistantTypes.ToolCallTrace("fake", false));
        assertThat(auditedCalls().getValue()).containsExactly(new AssistantTypes.AuditedCall("fake", false, "{}"));
    }

    @Test
    void unexpectedRuntimeExceptionFromToolBecomesErrorResultWithoutMessage() {
        FakeTool tool = new FakeTool(() -> {
            throw new IllegalStateException("bí mật nội bộ");
        });
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        ToolResult result = lastToolResult(model, 1);
        assertThat(result.isError()).isTrue();
        assertThat(result.content()).doesNotContain("bí mật");
    }

    @Test
    void modelFailureAfterToolRanStillAuditsTheCall() {
        FakeTool tool = new FakeTool(() -> "{}");
        ScriptedModel model = new ScriptedModel(n -> {
            if (n == 1) {
                return toolUse("fake");
            }
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "model sập");
        });

        assertThatThrownBy(() -> service(model, tool).chat(ctx, TOKEN, ask("hi"), null))
                .isInstanceOf(ApiException.class);

        assertThat(auditedCalls().getValue()).containsExactly(new AssistantTypes.AuditedCall("fake", true, "{}"));
    }

    @Test
    void auditRecordsToolInputTruncatedTo500Chars() {
        FakeTool tool = new FakeTool(() -> "{}");
        String longValue = "x".repeat(900);
        ScriptedModel model = new ScriptedModel(n -> n == 1
                ? toolUseWithInput("fake", "{\"q\":\"" + longValue + "\"}") : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        AssistantTypes.AuditedCall call = auditedCalls().getValue().get(0);
        assertThat(call.input()).hasSize(500).startsWith("{\"q\":\"xxx");
    }

    @Test
    void multipleToolUsesInOneReplyYieldOneUserMessageWithAllResults() {
        FakeTool tool = new FakeTool(() -> "{}");
        ModelReply two = new ModelReply(List.of(
                new ToolUse("a1", "fake", JSON.createObjectNode()),
                new ToolUse("b2", "fake", JSON.createObjectNode())), StopReason.TOOL_USE);
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? two : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        List<ModelMessage> second = model.calls.get(1);
        assertThat(second).hasSize(3);
        assertThat(second.get(1).role()).isEqualTo("assistant");
        assertThat(second.get(1).content()).extracting(b -> ((ToolUse) b).id()).containsExactly("a1", "b2");
        ModelMessage user = second.get(2);
        assertThat(user.role()).isEqualTo("user");
        assertThat(user.content()).extracting(b -> ((ToolResult) b).toolUseId()).containsExactly("a1", "b2");
    }

    @Test
    void lastRoundToolRequestsAreNotExecutedNorAudited() {
        FakeTool tool = new FakeTool(() -> "{}");
        ScriptedModel model = new ScriptedModel(n -> toolUse("fake"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"), null);

        assertThat(model.calls).hasSize(2);
        assertThat(tool.runs).hasSize(1);
        assertThat(answer.toolCalls()).hasSize(1);
        assertThat(auditedCalls().getValue()).hasSize(1);
    }

    @Test
    void blankFinalTextFallsBackToFixedSentence() {
        ScriptedModel model = new ScriptedModel(n -> new ModelReply(List.of(), StopReason.MAX_TOKENS));

        ChatAnswer answer = service(model).chat(ctx, TOKEN, ask("hi"), null);

        assertThat(answer.reply()).isEqualTo("Trợ lý chưa có câu trả lời. Hãy thử diễn đạt lại câu hỏi.");
    }

    private AssistantService serviceOf(List<ModelClient> clients) {
        return new AssistantService(new ModelClientRegistry(clients, props), new ToolRegistry(List.of()), props, audit);
    }

    private static ScriptedModel provider(String id, String reply) {
        ScriptedModel m = new ScriptedModel(n -> text(reply));
        m.id = id;
        return m;
    }

    @Test
    void chatUsesRequestedProviderAndAuditsProviderAndModel() {
        ScriptedModel claude = provider("claude", "từ claude");
        ScriptedModel gemini = provider("gemini", "từ gemini");

        ChatAnswer answer = serviceOf(List.of(claude, gemini)).chat(ctx, TOKEN, ask("hi"), "gemini");

        assertThat(answer.reply()).isEqualTo("từ gemini");
        assertThat(answer.provider()).isEqualTo("gemini");
        assertThat(claude.calls).isEmpty();
        verify(audit).record(any(), anyString(), anyList(), org.mockito.ArgumentMatchers.eq("gemini"),
                org.mockito.ArgumentMatchers.eq("fake-model"));
    }

    @Test
    void chatWithoutProviderUsesDefault() {
        ScriptedModel claude = provider("claude", "từ claude");
        ScriptedModel gemini = provider("gemini", "từ gemini");

        ChatAnswer answer = serviceOf(List.of(claude, gemini)).chat(ctx, TOKEN, ask("hi"), null);

        assertThat(answer.provider()).isEqualTo("claude");
        assertThat(gemini.calls).isEmpty();
    }

    @Test
    void unknownOrUnconfiguredProviderIs400WithoutModelCallOrAudit() {
        ScriptedModel claude = provider("claude", "x");
        ScriptedModel gemini = provider("gemini", "y");
        gemini.configured = false;
        AssistantService svc = serviceOf(List.of(claude, gemini));

        assertBadRequest(() -> svc.chat(ctx, TOKEN, ask("hi"), "gemini"));
        assertBadRequest(() -> svc.chat(ctx, TOKEN, ask("hi"), "gpt"));

        assertThat(claude.calls).isEmpty();
        assertThat(gemini.calls).isEmpty();
        verify(audit, never()).record(any(), anyString(), anyList(), any(), any());
    }

    @Test
    void noConfiguredProviderIs503WithoutAudit() {
        ScriptedModel claude = provider("claude", "x");
        claude.configured = false;

        assertThatThrownBy(() -> serviceOf(List.of(claude)).chat(ctx, TOKEN, ask("hi"), null))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
        verify(audit, never()).record(any(), anyString(), anyList(), any(), any());
    }

    @Test
    void invalidHistoryIsRejectedBeforeProviderSelection() {
        ScriptedModel claude = provider("claude", "x");
        assertBadRequest(() -> serviceOf(List.of(claude)).chat(ctx, TOKEN, List.of(), "gpt"));
    }

    /** Công cụ giả tên draft_order: trả nháp cố định, ghi đè audit/extract như công cụ thật. */
    private static class FakeDraftTool implements AssistantTool {
        private final String output;
        private final AssistantTypes.DraftOrder draft;

        FakeDraftTool(String output, AssistantTypes.DraftOrder draft) {
            this.output = output;
            this.draft = draft;
        }

        public String name() {
            return "draft_order";
        }

        public String description() {
            return "d";
        }

        public JsonNode inputSchema() {
            return JSON.createObjectNode();
        }

        public String execute(JsonNode input, String bearerToken) {
            return output;
        }

        public String auditInput(String rawInput) {
            return "[ẩn, độ dài=" + rawInput.length() + "]";
        }

        public AssistantTypes.DraftOrder extractDraft(String out) {
            return draft;
        }
    }

    private static AssistantTypes.DraftOrder sampleDraft() {
        return new AssistantTypes.DraftOrder("c1", "HD-1", "2026-12-01", "p1", "b1", "USD", "EXPORT",
                List.of(new AssistantTypes.DraftOrderLine("pr1", "5", "2", "10.0000")), "10.0000", List.of());
    }

    @Test
    void draftOrderResultIsReturnedInAnswerAndInputIsRedactedInAudit() {
        FakeDraftTool tool = new FakeDraftTool("{\"draft\":{}}", sampleDraft());
        String json = "{\"lines\":[{\"quantity\":\"98765\",\"unitPrice\":\"4321.5\"}]}";
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUseWithInput("draft_order", json) : text("Đã soạn"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("tạo đơn"), null);

        assertThat(answer.draft()).isEqualTo(sampleDraft());
        ArgumentCaptor<List<AssistantTypes.AuditedCall>> calls = ArgumentCaptor.forClass(List.class);
        verify(audit).record(any(), anyString(), calls.capture(), any(), any());
        assertThat(calls.getValue()).hasSize(1);
        assertThat(calls.getValue().get(0).input()).doesNotContain("98765", "4321.5").contains("độ dài=");
    }

    @Test
    void answerHasNoDraftWhenToolReturnsNone() {
        FakeDraftTool tool = new FakeDraftTool("{\"candidates\":[]}", null);
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("draft_order") : text("Chọn hợp đồng nào?"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("tạo đơn"), null);

        assertThat(answer.draft()).isNull();
        assertThat(JSON.writeValueAsString(answer)).doesNotContain("\"draft\":");
    }

    @Test
    void answerWithoutAnyToolHasNoDraft() {
        ScriptedModel model = new ScriptedModel(n -> text("Xin chào"));

        assertThat(service(model).chat(ctx, TOKEN, ask("hi"), null).draft()).isNull();
    }

    @Test
    void systemPromptKeepsReadOnlyRuleButAllowsDraftOrderWithoutClaimingCreation() {
        assertThat(AssistantService.SYSTEM_PROMPT).contains("draft_order", "Mở để chỉnh và lưu", "NHÁP",
                "search_products", "ĐỌC");
    }

    private AssistantService fiveRoundService(ModelClient model, AssistantTool tool) {
        AssistantProperties five = new AssistantProperties("k", "m", "http://c", 5, 100, 20, 4000,
                "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60), "gk", "gm", "http://g",
                "");
        return new AssistantService(new ModelClientRegistry(List.of(model), five), new ToolRegistry(List.of(tool)),
                five, audit);
    }

    @Test
    void laterDraftOrderCallReturningCandidatesClearsEarlierDraft() {
        int[] runs = {0};
        FakeDraftTool tool = new FakeDraftTool("{}", null) {
            @Override
            public String execute(JsonNode input, String bearerToken) {
                return ++runs[0] == 1 ? "{\"draft\":{}}" : "{\"candidates\":[]}";
            }

            @Override
            public AssistantTypes.DraftOrder extractDraft(String out) {
                return out.contains("\"draft\"") ? sampleDraft() : null;
            }
        };
        ScriptedModel model = new ScriptedModel(n -> n <= 2 ? toolUse("draft_order") : text("Chọn hợp đồng nào?"));

        ChatAnswer answer = fiveRoundService(model, tool).chat(ctx, TOKEN, ask("tạo đơn"), null);

        assertThat(runs[0]).isEqualTo(2);
        assertThat(answer.draft()).isNull();
    }

    @Test
    void laterFailingDraftOrderCallClearsEarlierDraft() {
        int[] runs = {0};
        FakeDraftTool tool = new FakeDraftTool("{}", null) {
            @Override
            public String execute(JsonNode input, String bearerToken) {
                if (++runs[0] == 2) {
                    throw new IllegalArgumentException("sai");
                }
                return "{\"draft\":{}}";
            }

            @Override
            public AssistantTypes.DraftOrder extractDraft(String out) {
                return sampleDraft();
            }
        };
        ScriptedModel model = new ScriptedModel(n -> n <= 2 ? toolUse("draft_order") : text("Lỗi"));

        assertThat(fiveRoundService(model, tool).chat(ctx, TOKEN, ask("tạo đơn"), null).draft()).isNull();
    }
}
