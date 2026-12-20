package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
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

class GeminiModelClientTest {

    private static final String BASE = "https://gemini.test";
    private static final String URL = BASE + "/v1beta/models/gemini-3.6-flash:generateContent";
    private static final String KEY = "AIza-test-secret";
    private static final ObjectMapper JSON = new ObjectMapper();

    private static AssistantProperties props(String geminiKey) {
        return new AssistantProperties("claude-key", "claude-sonnet-5-5", "https://claude.test", 5, 8000, 20, 4000,
                "http://trade", "http://finance", "http://logistics", Duration.ofSeconds(60),
                geminiKey, "gemini-3.6-flash", BASE, "");
    }

    private static List<ToolSpec> tools() {
        JsonNode schema = JSON.readTree("""
                {"type":"object","additionalProperties":false,
                 "properties":{"q":{"type":"string","format":"uuid"},
                               "n":{"type":"string","enum":["a","b"]}}}""");
        return List.of(new ToolSpec("tim_don_hang", "Tìm đơn hàng", schema));
    }

    private static List<ModelMessage> question() {
        return List.of(new ModelMessage("user", List.of(new ContentBlock.Text("Có bao nhiêu đơn?"))));
    }

    private static GeminiModelClient client(RestClient.Builder builder, String key) {
        return new GeminiModelClient(builder.build(), props(key), JSON);
    }

    private static JsonNode json(String s) {
        return JSON.readTree(s);
    }

    @Test
    void metadataIdentifiesGemini() {
        GeminiModelClient c = client(RestClient.builder(), KEY);
        assertThat(c.id()).isEqualTo("gemini");
        assertThat(c.label()).isEqualTo("Gemini");
        assertThat(c.modelName()).isEqualTo("gemini-3.6-flash");
        assertThat(c.configured()).isTrue();
        assertThat(client(RestClient.builder(), " ").configured()).isFalse();
    }

    @Test
    void requestHasUrlKeyHeaderSystemContentsAndTools() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("x-goog-api-key", KEY))
                .andExpect(jsonPath("$.systemInstruction.parts[0].text").value("Bạn là trợ lý XNK"))
                .andExpect(jsonPath("$.contents[0].role").value("user"))
                .andExpect(jsonPath("$.contents[0].parts[0].text").value("Có bao nhiêu đơn?"))
                .andExpect(jsonPath("$.tools[0].functionDeclarations[0].name").value("tim_don_hang"))
                .andExpect(jsonPath("$.tools[0].functionDeclarations[0].parameters.type").value("object"))
                .andExpect(jsonPath("$.tools[0].functionDeclarations[0].parameters.properties.n.enum[1]").value("b"))
                .andExpect(jsonPath("$.tools[0].functionDeclarations[0].parameters", not(hasKey("additionalProperties"))))
                .andExpect(jsonPath("$.tools[0].functionDeclarations[0].parameters.properties.q",
                        not(hasKey("format"))))
                .andExpect(jsonPath("$.generationConfig.maxOutputTokens").value(16384))
                .andExpect(jsonPath("$.generationConfig.thinkingConfig.thinkingLevel").value("low"))
                .andRespond(withSuccess("""
                        {"candidates":[{"finishReason":"STOP","content":{"role":"model","parts":[{"text":"Có 3."}]}}]}
                        """, MediaType.APPLICATION_JSON));

        ModelReply reply = client(builder, KEY).complete("Bạn là trợ lý XNK", question(), tools());

        assertThat(reply.stopReason()).isEqualTo(StopReason.END_TURN);
        assertThat(reply.content()).containsExactly(new ContentBlock.Text("Có 3."));
        server.verify();
    }

    @Test
    void functionCallWithSignatureBecomesToolUseCarryingProviderData() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL)).andRespond(withSuccess("""
                {"candidates":[{"finishReason":"STOP","content":{"role":"model","parts":[
                  {"functionCall":{"id":"fc-1","name":"tim_don_hang","args":{"q":"ABC"}},"thoughtSignature":"SIG-A"}]}}]}
                """, MediaType.APPLICATION_JSON));

        ModelReply reply = client(builder, KEY).complete("s", question(), tools());

        assertThat(reply.stopReason()).isEqualTo(StopReason.TOOL_USE);
        ContentBlock.ToolUse use = (ContentBlock.ToolUse) reply.content().get(0);
        assertThat(use.id()).isEqualTo("fc-1");
        assertThat(use.name()).isEqualTo("tim_don_hang");
        assertThat(use.input().get("q").asString()).isEqualTo("ABC");
        assertThat(use.providerData()).contains("SIG-A");
    }

    @Test
    void historyReplaysFunctionCallWithSignatureAndMatchingFunctionResponse() {
        ContentBlock.ToolUse use = new ContentBlock.ToolUse("fc-1", "tim_don_hang", json("{\"q\":\"ABC\"}"),
                "{\"thoughtSignature\":\"SIG-A\",\"hasId\":true}");
        List<ModelMessage> history = List.of(
                question().get(0),
                new ModelMessage("assistant", List.of(new ContentBlock.Text("Để tôi tra."), use)),
                new ModelMessage("user", List.of(new ContentBlock.ToolResult("fc-1", "3 đơn", false))));
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL))
                .andExpect(jsonPath("$.contents[1].role").value("model"))
                .andExpect(jsonPath("$.contents[1].parts[0].text").value("Để tôi tra."))
                .andExpect(jsonPath("$.contents[1].parts[1].functionCall.name").value("tim_don_hang"))
                .andExpect(jsonPath("$.contents[1].parts[1].functionCall.id").value("fc-1"))
                .andExpect(jsonPath("$.contents[1].parts[1].functionCall.args.q").value("ABC"))
                .andExpect(jsonPath("$.contents[1].parts[1].thoughtSignature").value("SIG-A"))
                .andExpect(jsonPath("$.contents[2].role").value("user"))
                .andExpect(jsonPath("$.contents[2].parts.length()").value(1))
                .andExpect(jsonPath("$.contents[2].parts[0].functionResponse.name").value("tim_don_hang"))
                .andExpect(jsonPath("$.contents[2].parts[0].functionResponse.id").value("fc-1"))
                .andExpect(jsonPath("$.contents[2].parts[0].functionResponse.response.result").value("3 đơn"))
                .andRespond(withSuccess("""
                        {"candidates":[{"finishReason":"STOP","content":{"parts":[{"text":"Xong"}]}}]}
                        """, MediaType.APPLICATION_JSON));

        client(builder, KEY).complete("s", history, tools());
        server.verify();
    }

    @Test
    void errorResultIsSentUnderErrorKey() {
        ContentBlock.ToolUse use = new ContentBlock.ToolUse("fc-1", "tim_don_hang", json("{}"),
                "{\"hasId\":true}");
        List<ModelMessage> history = List.of(question().get(0),
                new ModelMessage("assistant", List.of(use)),
                new ModelMessage("user", List.of(new ContentBlock.ToolResult("fc-1", "lỗi", true))));
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL))
                .andExpect(jsonPath("$.contents[2].parts[0].functionResponse.response.error").value("lỗi"))
                .andExpect(jsonPath("$.contents[1].parts[0]", not(hasKey("thoughtSignature"))))
                .andRespond(withSuccess("{\"candidates\":[{\"finishReason\":\"STOP\",\"content\":{\"parts\":[]}}]}",
                        MediaType.APPLICATION_JSON));

        client(builder, KEY).complete("s", history, tools());
        server.verify();
    }

    @Test
    void parallelCallsKeepOrderAndGetOneResponseEach() {
        // Chỉ part functionCall đầu tiên có chữ ký (tài liệu thought-signatures); part thứ hai không có.
        ContentBlock.ToolUse a = new ContentBlock.ToolUse("a", "tim_don_hang", json("{}"),
                "{\"thoughtSignature\":\"SIG-1\",\"hasId\":true}");
        ContentBlock.ToolUse b = new ContentBlock.ToolUse("b", "tim_don_hang", json("{}"), "{\"hasId\":true}");
        List<ModelMessage> history = List.of(question().get(0),
                new ModelMessage("assistant", List.of(a, b)),
                new ModelMessage("user", List.of(new ContentBlock.ToolResult("a", "ra", false),
                        new ContentBlock.ToolResult("b", "rb", false))));
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL))
                .andExpect(jsonPath("$.contents[1].parts.length()").value(2))
                .andExpect(jsonPath("$.contents[1].parts[0].thoughtSignature").value("SIG-1"))
                .andExpect(jsonPath("$.contents[1].parts[1]", not(hasKey("thoughtSignature"))))
                .andExpect(jsonPath("$.contents[2].parts.length()").value(2))
                .andExpect(jsonPath("$.contents[2].parts[0].functionResponse.id").value("a"))
                .andExpect(jsonPath("$.contents[2].parts[0].functionResponse.response.result").value("ra"))
                .andExpect(jsonPath("$.contents[2].parts[1].functionResponse.id").value("b"))
                .andExpect(jsonPath("$.contents[2].parts[1].functionResponse.response.result").value("rb"))
                .andRespond(withSuccess("{\"candidates\":[{\"finishReason\":\"STOP\",\"content\":{\"parts\":[]}}]}",
                        MediaType.APPLICATION_JSON));

        client(builder, KEY).complete("s", history, tools());
        server.verify();
    }

    @Test
    void parallelFunctionCallsInReplyAllBecomeToolUses() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL)).andRespond(withSuccess("""
                {"candidates":[{"finishReason":"STOP","content":{"parts":[
                  {"functionCall":{"id":"x","name":"tim_don_hang","args":{}},"thoughtSignature":"S1"},
                  {"functionCall":{"id":"y","name":"tim_don_hang","args":{}}}]}}]}
                """, MediaType.APPLICATION_JSON));

        ModelReply reply = client(builder, KEY).complete("s", question(), tools());

        assertThat(reply.content()).hasSize(2);
        assertThat(((ContentBlock.ToolUse) reply.content().get(0)).providerData()).contains("S1");
        assertThat(((ContentBlock.ToolUse) reply.content().get(1)).providerData()).doesNotContain("S1");
    }

    @Test
    void missingFunctionCallIdGetsSyntheticIdAndIsNotSentBack() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL)).andRespond(withSuccess("""
                {"candidates":[{"finishReason":"STOP","content":{"parts":[
                  {"functionCall":{"name":"tim_don_hang","args":{"q":"1"}}}]}}]}
                """, MediaType.APPLICATION_JSON));
        ContentBlock.ToolUse use = (ContentBlock.ToolUse) client(builder, KEY)
                .complete("s", question(), tools()).content().get(0);
        assertThat(use.id()).isNotBlank();

        RestClient.Builder builder2 = RestClient.builder();
        MockRestServiceServer server2 = MockRestServiceServer.bindTo(builder2).build();
        server2.expect(requestTo(URL))
                .andExpect(jsonPath("$.contents[1].parts[0].functionCall", not(hasKey("id"))))
                .andExpect(jsonPath("$.contents[2].parts[0].functionResponse.name").value("tim_don_hang"))
                .andExpect(jsonPath("$.contents[2].parts[0].functionResponse", not(hasKey("id"))))
                .andRespond(withSuccess("{\"candidates\":[{\"finishReason\":\"STOP\",\"content\":{\"parts\":[]}}]}",
                        MediaType.APPLICATION_JSON));
        client(builder2, KEY).complete("s", List.of(question().get(0),
                new ModelMessage("assistant", List.of(use)),
                new ModelMessage("user", List.of(new ContentBlock.ToolResult(use.id(), "ok", false)))), tools());
        server2.verify();
    }

    @Test
    void thoughtPartsAreIgnored() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL)).andRespond(withSuccess("""
                {"candidates":[{"finishReason":"STOP","content":{"parts":[
                  {"text":"suy nghĩ","thought":true},{"text":"Đáp án"}]}}]}
                """, MediaType.APPLICATION_JSON));

        ModelReply reply = client(builder, KEY).complete("s", question(), tools());

        assertThat(reply.content()).containsExactly(new ContentBlock.Text("Đáp án"));
    }

    @Test
    void emptyTextPartsAreSkippedInReplyAndNeverReplayed() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL)).andRespond(withSuccess("""
                {"candidates":[{"finishReason":"STOP","content":{"parts":[
                  {"functionCall":{"id":"fc-1","name":"tim_don_hang","args":{}},"thoughtSignature":"S"},
                  {"text":"","thoughtSignature":"T"}]}}]}
                """, MediaType.APPLICATION_JSON));

        ModelReply reply = client(builder, KEY).complete("s", question(), tools());

        assertThat(reply.content()).hasSize(1);
        assertThat(reply.content().get(0)).isInstanceOf(ContentBlock.ToolUse.class);
        assertThat(reply.stopReason()).isEqualTo(StopReason.TOOL_USE);

        ContentBlock.ToolUse use = (ContentBlock.ToolUse) reply.content().get(0);
        List<ModelMessage> history = List.of(question().get(0),
                new ModelMessage("assistant", List.of(new ContentBlock.Text(""), use)),
                new ModelMessage("user", List.of(new ContentBlock.ToolResult("fc-1", "ok", false))));
        RestClient.Builder builder2 = RestClient.builder();
        MockRestServiceServer server2 = MockRestServiceServer.bindTo(builder2).build();
        server2.expect(requestTo(URL))
                .andExpect(jsonPath("$.contents[1].parts.length()").value(1))
                .andExpect(jsonPath("$.contents[1].parts[0].functionCall.name").value("tim_don_hang"))
                .andRespond(withSuccess("{\"candidates\":[{\"finishReason\":\"STOP\",\"content\":{\"parts\":[]}}]}",
                        MediaType.APPLICATION_JSON));
        client(builder2, KEY).complete("s", history, tools());
        server2.verify();
    }

    @Test
    void maxTokensAndOtherFinishReasonsAreMapped() {
        assertThat(finish("MAX_TOKENS")).isEqualTo(StopReason.MAX_TOKENS);
        assertThat(finish("SAFETY")).isEqualTo(StopReason.OTHER);
        assertThat(finish("PROHIBITED_CONTENT")).isEqualTo(StopReason.OTHER);
    }

    private StopReason finish(String reason) {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL)).andRespond(withSuccess(
                "{\"candidates\":[{\"finishReason\":\"" + reason + "\"}]}", MediaType.APPLICATION_JSON));
        return client(builder, KEY).complete("s", question(), tools()).stopReason();
    }

    @Test
    void emptyCandidatesFailsWithFixedMessage() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL)).andRespond(withSuccess(
                "{\"promptFeedback\":{\"blockReason\":\"SAFETY\"}}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client(builder, KEY).complete("s", question(), tools()))
                .isInstanceOfSatisfying(ApiException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE);
                    assertThat(ex.getMessage()).doesNotContain("SAFETY");
                });
    }

    @Test
    void blankKeyFailsWithoutCallingNetwork() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

        assertThatThrownBy(() -> client(builder, " ").complete("s", question(), tools()))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
        server.verify();
    }

    @Test
    void httpErrorsBecomeDependencyUnavailableWithoutKey() {
        for (HttpStatus status : List.of(HttpStatus.BAD_REQUEST, HttpStatus.TOO_MANY_REQUESTS,
                HttpStatus.INTERNAL_SERVER_ERROR)) {
            RestClient.Builder builder = RestClient.builder();
            MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
            server.expect(requestTo(URL)).andRespond(withStatus(status).contentType(MediaType.APPLICATION_JSON)
                    .body("{\"error\":{\"message\":\"echo " + KEY + "\"}}"));

            assertThatThrownBy(() -> client(builder, KEY).complete("s", question(), tools()))
                    .isInstanceOfSatisfying(ApiException.class, ex -> {
                        assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE);
                        assertThat(ex.getMessage()).doesNotContain(KEY);
                    });
        }
    }
}
