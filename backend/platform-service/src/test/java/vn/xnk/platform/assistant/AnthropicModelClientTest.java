package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock;
import vn.xnk.platform.assistant.ModelTypes.ModelMessage;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.StopReason;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

class AnthropicModelClientTest {

    private static final String BASE = "https://claude.test";
    private static final String KEY = "sk-ant-test-secret";
    private static final ObjectMapper JSON = new ObjectMapper();

    private static AssistantProperties props(String apiKey) {
        return new AssistantProperties(apiKey, "claude-sonnet-5-5", BASE, 5, 8000, 20, 4000,
                "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60), "gk", "gm", "http://g", "");
    }

    private static List<ToolSpec> tools() {
        JsonNode schema = JSON.readTree("{\"type\":\"object\",\"properties\":{\"q\":{\"type\":\"string\"}}}");
        return List.of(new ToolSpec("tim_don_hang", "Tìm đơn hàng", schema));
    }

    private static List<ModelMessage> messages() {
        return List.of(new ModelMessage("user", List.of(new ContentBlock.Text("Có bao nhiêu đơn?"))));
    }

    @Test
    void toolUseReplyIsParsed() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(BASE + "/v1/messages"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("x-api-key", KEY))
                .andExpect(header("anthropic-version", "2026-10-21"))
                .andExpect(jsonPath("$.model").value("claude-sonnet-5-5"))
                .andExpect(jsonPath("$.max_tokens").value(1024))
                .andExpect(jsonPath("$.system").value("Bạn là trợ lý XNK"))
                .andExpect(jsonPath("$.tools[0].name").value("tim_don_hang"))
                .andExpect(jsonPath("$.tools[0].input_schema.type").value("object"))
                .andExpect(jsonPath("$.messages[0].role").value("user"))
                .andExpect(jsonPath("$.messages[0].content[0].type").value("text"))
                .andRespond(withSuccess("""
                        {"stop_reason":"tool_use","content":[
                          {"type":"text","text":"Để tôi tra."},
                          {"type":"tool_use","id":"toolu_1","name":"tim_don_hang","input":{"q":"ABC"}}]}
                        """, MediaType.APPLICATION_JSON));

        ModelReply reply = new AnthropicModelClient(builder.build(), props(KEY), JSON)
                .complete("Bạn là trợ lý XNK", messages(), tools());

        assertThat(reply.stopReason()).isEqualTo(StopReason.TOOL_USE);
        assertThat(reply.content()).hasSize(2);
        assertThat(reply.content().get(0)).isEqualTo(new ContentBlock.Text("Để tôi tra."));
        ContentBlock.ToolUse use = (ContentBlock.ToolUse) reply.content().get(1);
        assertThat(use.id()).isEqualTo("toolu_1");
        assertThat(use.name()).isEqualTo("tim_don_hang");
        assertThat(use.input().get("q").asString()).isEqualTo("ABC");
        server.verify();
    }

    @Test
    void toolResultIsSerializedAsUserBlock() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(BASE + "/v1/messages"))
                .andExpect(jsonPath("$.messages[0].content[0].type").value("tool_result"))
                .andExpect(jsonPath("$.messages[0].content[0].tool_use_id").value("toolu_1"))
                .andExpect(jsonPath("$.messages[0].content[0].content").value("kết quả"))
                .andExpect(jsonPath("$.messages[0].content[0].is_error").value(true))
                .andRespond(withSuccess("{\"stop_reason\":\"end_turn\",\"content\":[]}", MediaType.APPLICATION_JSON));

        new AnthropicModelClient(builder.build(), props(KEY), JSON).complete("s",
                List.of(new ModelMessage("user", List.of(new ContentBlock.ToolResult("toolu_1", "kết quả", true)))),
                List.of());
        server.verify();
    }

    @Test
    void endTurnTextReplyIsParsed() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(BASE + "/v1/messages"))
                .andRespond(withSuccess("""
                        {"stop_reason":"end_turn","content":[{"type":"text","text":"Có 3 đơn."}]}
                        """, MediaType.APPLICATION_JSON));

        ModelReply reply = new AnthropicModelClient(builder.build(), props(KEY), JSON)
                .complete("s", messages(), tools());

        assertThat(reply.stopReason()).isEqualTo(StopReason.END_TURN);
        assertThat(reply.content()).containsExactly(new ContentBlock.Text("Có 3 đơn."));
    }

    @Test
    void unknownStopReasonMapsToOther() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(BASE + "/v1/messages"))
                .andRespond(withSuccess("{\"stop_reason\":\"refusal\",\"content\":[]}", MediaType.APPLICATION_JSON));

        ModelReply reply = new AnthropicModelClient(builder.build(), props(KEY), JSON)
                .complete("s", messages(), tools());

        assertThat(reply.stopReason()).isEqualTo(StopReason.OTHER);
    }

    @Test
    void blankApiKeyFailsWithoutCallingNetwork() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        assertThatThrownBy(() -> new AnthropicModelClient(builder.build(), props(" "), JSON)
                .complete("s", messages(), tools()))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
        server.verify();
    }

    @Test
    void rateLimitAndServerErrorsBecomeDependencyUnavailableWithoutKey() {
        for (HttpStatus status : List.of(HttpStatus.TOO_MANY_REQUESTS, HttpStatus.BAD_GATEWAY,
                HttpStatus.INTERNAL_SERVER_ERROR)) {
            RestClient.Builder builder = RestClient.builder();
            MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
            server.expect(requestTo(BASE + "/v1/messages"))
                    .andRespond(withStatus(status).contentType(MediaType.APPLICATION_JSON)
                            .body("{\"error\":{\"message\":\"echo " + KEY + "\"}}"));

            assertThatThrownBy(() -> new AnthropicModelClient(builder.build(), props(KEY), JSON)
                    .complete("s", messages(), tools()))
                    .isInstanceOfSatisfying(ApiException.class, ex -> {
                        assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE);
                        assertThat(ex.getMessage()).doesNotContain(KEY);
                    });
        }
    }

    @Test
    void nullToolInputBecomesEmptyObject() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(BASE + "/v1/messages")).andRespond(withSuccess("""
                {"stop_reason":"tool_use","content":[
                  {"type":"tool_use","id":"toolu_1","name":"tim_don_hang","input":null}]}
                """, MediaType.APPLICATION_JSON));

        ModelReply reply = new AnthropicModelClient(builder.build(), props(KEY), JSON)
                .complete("s", messages(), tools());

        ContentBlock.ToolUse use = (ContentBlock.ToolUse) reply.content().get(0);
        assertThat(use.input().isObject()).isTrue();
        assertThat(use.input().size()).isZero();
    }
}
