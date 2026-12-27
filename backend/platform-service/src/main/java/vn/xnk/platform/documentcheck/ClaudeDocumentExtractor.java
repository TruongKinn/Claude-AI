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
 * Claude Messages API. Đã đối chiếu tài liệu: PDF là khối {@code document}, ảnh là khối {@code image}, cùng
 * {@code source{type:base64, media_type, data}} và đứng trước phần chữ; JSON theo lược đồ qua
 * {@code output_config.format{type:json_schema, schema}}, chỉ đọc khi {@code stop_reason = end_turn}. Ảnh tối đa 10 MB
 * sau khi mã hóa base64.
 */
@Component
class ClaudeDocumentExtractor extends DocumentExtractor {

    private static final String API_VERSION = "2026-10-21";

    private final AssistantProperties assistant;

    ClaudeDocumentExtractor(RestClient.Builder builder, DocumentCheckProperties properties,
            AssistantProperties assistant) {
        super(builder, properties);
        this.assistant = assistant;
    }

    @Override
    String providerId() {
        return "claude";
    }

    @Override
    int maxImageBytes() {
        return 7_500_000;
    }

    @Override
    Optional<String> extract(Kind kind, DocumentContent content) {
        Map<String, Object> block = switch (content) {
            case DocumentContent.Binary b -> Map.of("type", b.isImage() ? "image" : "document", "source", Map.of(
                    "type", "base64", "media_type", b.mediaType(),
                    "data", Base64.getEncoder().encodeToString(b.bytes())));
            case DocumentContent.Text t -> Map.of("type", "text", "text", ExtractionPrompt.wrapped(t.text()));
        };
        Map<String, Object> body = Map.of(
                "model", assistant.model(),
                "max_tokens", MAX_OUTPUT_TOKENS,
                "system", ExtractionPrompt.SYSTEM,
                "messages", List.of(Map.of("role", "user", "content", List.of(block,
                        Map.of("type", "text", "text", ExtractionPrompt.request(kind))))),
                "output_config", Map.of("format", Map.of("type", "json_schema",
                        "schema", ExtractionPrompt.schema())));
        JsonNode reply = post(assistant.baseUrl() + "/v1/messages",
                Map.of("x-api-key", assistant.apiKey(), "anthropic-version", API_VERSION), body);
        if (!"end_turn".equals(reply.path("stop_reason").asString(""))) {
            return Optional.empty();
        }
        StringBuilder text = new StringBuilder();
        for (JsonNode part : reply.path("content")) {
            if ("text".equals(part.path("type").asString(""))) {
                text.append(part.path("text").asString(""));
            }
        }
        return text.isEmpty() ? Optional.empty() : Optional.of(text.toString());
    }
}
