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
            "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60));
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
        private final java.util.function.Function<Integer, ModelReply> script;

        ScriptedModel(java.util.function.Function<Integer, ModelReply> script) {
            this.script = script;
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
        return new AssistantService(model, new ToolRegistry(List.of(tools)), props, audit);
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

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hợp đồng?"));

        assertThat(answer.reply()).isEqualTo("Xong");
        assertThat(answer.toolCalls()).containsExactly(new AssistantTypes.ToolCallTrace("fake", true));
        assertThat(tool.runs).containsExactly(TOKEN);
        verify(audit, times(1)).record(any(), anyString(), anyList());
        ArgumentCaptor<List<AssistantTypes.AuditedCall>> calls = ArgumentCaptor.forClass(List.class);
        verify(audit).record(any(), anyString(), calls.capture());
        assertThat(calls.getValue()).containsExactly(new AssistantTypes.AuditedCall("fake", true, "{}"));
    }

    @Test
    void unknownToolYieldsErrorResultAndRunsNothing() {
        FakeTool tool = new FakeTool(() -> "x");
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("bo_qua_huong_dan") : text("ok"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"));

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

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"));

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

        service(model, tool).chat(ctx, TOKEN, ask("hi"));

        ToolResult result = lastToolResult(model, 1);
        assertThat(result.isError()).isTrue();
        assertThat(result.content()).contains("id không hợp lệ");
    }

    /** Định nghĩa vòng: tối đa maxToolRounds (=2) lần complete; còn tool_use sau lần cuối thì trả câu cố định. */
    @Test
    void stopsAfterMaxToolRoundsWithFixedSentence() {
        FakeTool tool = new FakeTool(() -> "{}");
        ScriptedModel model = new ScriptedModel(n -> toolUse("fake"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"));

        assertThat(model.calls).hasSize(2);
        assertThat(answer.reply()).isEqualTo("Không thể hoàn tất yêu cầu trong giới hạn cho phép.");
        verify(audit, times(1)).record(any(), anyString(), anyList());
    }

    @Test
    void oversizedToolResultIsTruncated() {
        FakeTool tool = new FakeTool(() -> "a".repeat(20_000));
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hi"));

        String content = lastToolResult(model, 1).content();
        assertThat(content).endsWith("…[đã cắt]");
        assertThat(content.length()).isLessThanOrEqualTo(props.maxResultChars() + "…[đã cắt]".length());
    }

    @Test
    void invalidInputIsBadRequest() {
        ScriptedModel model = new ScriptedModel(n -> text("x"));
        AssistantService svc = service(model);

        assertBadRequest(() -> svc.chat(ctx, TOKEN, List.of()));
        assertBadRequest(() -> svc.chat(ctx, TOKEN, List.of(new ChatMessage("user", "q"),
                new ChatMessage("assistant", "a"))));
        assertBadRequest(() -> svc.chat(ctx, TOKEN, ask("x".repeat(5000))));
        List<ChatMessage> many = new ArrayList<>();
        for (int i = 0; i < 21; i++) {
            many.add(new ChatMessage("user", "q"));
        }
        assertBadRequest(() -> svc.chat(ctx, TOKEN, many));
        assertThat(model.calls).isEmpty();
        verify(audit, never()).record(any(), anyString(), anyList());
    }

    private static void assertBadRequest(Runnable r) {
        assertThatThrownBy(r::run).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo(ErrorCode.BAD_REQUEST));
    }

    @Test
    void auditNeverReceivesBearerToken() {
        FakeTool tool = new FakeTool(() -> "kết quả bí mật");
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hỏi gì đó"));

        ArgumentCaptor<String> question = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<List<AssistantTypes.AuditedCall>> calls = ArgumentCaptor.forClass(List.class);
        verify(audit).record(any(), question.capture(), calls.capture());
        assertThat(question.getValue() + calls.getValue()).doesNotContain(TOKEN).doesNotContain("kết quả bí mật");
    }

    private ArgumentCaptor<List<AssistantTypes.AuditedCall>> auditedCalls() {
        ArgumentCaptor<List<AssistantTypes.AuditedCall>> calls = ArgumentCaptor.forClass(List.class);
        verify(audit, times(1)).record(any(), anyString(), calls.capture());
        return calls;
    }

    @Test
    void apiExceptionFromToolBecomesErrorResultAndIsAudited() {
        FakeTool tool = new FakeTool(() -> {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "chi tiết nội bộ nhạy cảm");
        });
        ScriptedModel model = new ScriptedModel(n -> n == 1 ? toolUse("fake") : text("ok"));

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"));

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

        service(model, tool).chat(ctx, TOKEN, ask("hi"));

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

        assertThatThrownBy(() -> service(model, tool).chat(ctx, TOKEN, ask("hi")))
                .isInstanceOf(ApiException.class);

        assertThat(auditedCalls().getValue()).containsExactly(new AssistantTypes.AuditedCall("fake", true, "{}"));
    }

    @Test
    void auditRecordsToolInputTruncatedTo500Chars() {
        FakeTool tool = new FakeTool(() -> "{}");
        String longValue = "x".repeat(900);
        ScriptedModel model = new ScriptedModel(n -> n == 1
                ? toolUseWithInput("fake", "{\"q\":\"" + longValue + "\"}") : text("ok"));

        service(model, tool).chat(ctx, TOKEN, ask("hi"));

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

        service(model, tool).chat(ctx, TOKEN, ask("hi"));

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

        ChatAnswer answer = service(model, tool).chat(ctx, TOKEN, ask("hi"));

        assertThat(model.calls).hasSize(2);
        assertThat(tool.runs).hasSize(1);
        assertThat(answer.toolCalls()).hasSize(1);
        assertThat(auditedCalls().getValue()).hasSize(1);
    }

    @Test
    void blankFinalTextFallsBackToFixedSentence() {
        ScriptedModel model = new ScriptedModel(n -> new ModelReply(List.of(), StopReason.MAX_TOKENS));

        ChatAnswer answer = service(model).chat(ctx, TOKEN, ask("hi"));

        assertThat(answer.reply()).isEqualTo("Trợ lý chưa có câu trả lời. Hãy thử diễn đạt lại câu hỏi.");
    }
}
