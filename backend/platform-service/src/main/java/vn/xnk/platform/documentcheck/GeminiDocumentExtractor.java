package vn.xnk.platform.documentcheck;

import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.documentcheck.CheckTypes.Kind;

/**
 * Gemini {@code generateContent}. Đã đối chiếu tài liệu: tệp đi trong {@code inlineData{mimeType,data}}; JSON theo lược
 * đồ qua {@code generationConfig.responseFormat.text{mimeType:APPLICATION_JSON, schema}} ({@code responseSchema} và
 * {@code responseJsonSchema} đã bị đánh dấu lỗi thời). {@code maxOutputTokens} tính cả token suy nghĩ.
 */
@Component
class GeminiDocumentExtractor extends DocumentExtractor {

    private final AssistantProperties assistant;

    GeminiDocumentExtractor(RestClient.Builder builder, DocumentCheckProperties properties,
            AssistantProperties assistant) {
        super(builder, properties);
        this.assistant = assistant;
    }

    @Override
    String providerId() {
        return "gemini";
    }

    @Override
    int maxImageBytes() {
        return DocumentFileFetcher.MAX_BYTES;
    }

    @Override
    Optional<String> extract(Kind kind, DocumentContent content) {
        Map<String, Object> part = switch (content) {
            case DocumentContent.Binary b -> Map.of("inlineData", Map.of("mimeType", b.mediaType(),
                    "data", Base64.getEncoder().encodeToString(b.bytes())));
            case DocumentContent.Text t -> Map.of("text", ExtractionPrompt.wrapped(t.text()));
        };
        Map<String, Object> body = Map.of(
                "systemInstruction", Map.of("parts", List.of(Map.of("text", ExtractionPrompt.SYSTEM))),
                "contents", List.of(Map.of("role", "user", "parts", List.of(part,
                        Map.of("text", ExtractionPrompt.request(kind))))),
                "generationConfig", Map.of(
                        "maxOutputTokens", MAX_OUTPUT_TOKENS,
                        "thinkingConfig", Map.of("thinkingLevel", "low"),
                        "responseFormat", Map.of("text", Map.of("mimeType", "APPLICATION_JSON",
                                "schema", ExtractionPrompt.schema()))));
        JsonNode reply = post(assistant.geminiBaseUrl() + "/v1beta/models/" + assistant.geminiModel()
                + ":generateContent", Map.of("x-goog-api-key", assistant.geminiApiKey()), body);
        JsonNode candidate = reply.path("candidates").path(0);
        if (!"STOP".equals(candidate.path("finishReason").asString(""))) {
            return Optional.empty();
        }
        StringBuilder text = new StringBuilder();
        for (JsonNode p : candidate.path("content").path("parts")) {
            if (!p.path("thought").asBoolean(false)) {
                text.append(p.path("text").asString(""));
            }
        }
        return text.isEmpty() ? Optional.empty() : Optional.of(text.toString());
    }
}
