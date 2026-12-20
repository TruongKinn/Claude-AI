package vn.xnk.platform.assistant;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock;
import vn.xnk.platform.assistant.ModelTypes.ModelMessage;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.StopReason;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

/**
 * Gọi Claude Messages API bằng RestClient (không dùng SDK, không thêm dependency).
 *
 * <p>Đã đối chiếu tài liệu Messages API/tool use: POST {baseUrl}/v1/messages; header {@code x-api-key},
 * {@code anthropic-version} và {@code content-type: application/json}; body {@code model, max_tokens, system,
 * messages, tools[].{name, description, input_schema}}; khối {@code text}, {@code tool_use{id,name,input}} (assistant),
 * {@code tool_result{tool_use_id,content,is_error}} (user); {@code stop_reason} gồm end_turn, tool_use, max_tokens
 * (giá trị khác như refusal, pause_turn, stop_sequence gộp thành OTHER).
 *
 * <p>Ghi chú sai khác: tài liệu hiện hành dùng {@code anthropic-version: 2026-10-21} (bản 2023-06-01 cũ hơn). Phiên bản
 * mới bỏ tham số {@code temperature/top_p/top_k} (gửi sẽ 400) nên client không gửi chúng.
 *
 * <p>Khóa API không bao giờ vào log hay thông báo lỗi; chi tiết lỗi từ Claude chỉ ghi mã HTTP.
 */
@Component
public class AnthropicModelClient implements ModelClient {

    private static final Logger LOG = LoggerFactory.getLogger(AnthropicModelClient.class);
    private static final String API_VERSION = "2026-10-21";
    private static final int MAX_TOKENS = 1024;

    private final RestClient restClient;
    private final AssistantProperties properties;
    private final ObjectMapper mapper;

    @Autowired
    public AnthropicModelClient(RestClient.Builder builder, AssistantProperties properties, ObjectMapper mapper) {
        this(builder.requestFactory(factory(properties)).build(), properties, mapper);
    }

    AnthropicModelClient(RestClient restClient, AssistantProperties properties, ObjectMapper mapper) {
        this.restClient = restClient;
        this.properties = properties;
        this.mapper = mapper;
    }

    private static SimpleClientHttpRequestFactory factory(AssistantProperties properties) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(java.time.Duration.ofSeconds(5));
        factory.setReadTimeout(properties.timeout());
        return factory;
    }

    @Override
    public String id() {
        return "claude";
    }

    @Override
    public String label() {
        return "Claude";
    }

    @Override
    public String modelName() {
        return properties.model();
    }

    @Override
    public boolean configured() {
        return properties.apiKey() != null && !properties.apiKey().isBlank();
    }

    @Override
    public ModelReply complete(String system, List<ModelMessage> messages, List<ToolSpec> tools) {
        String apiKey = properties.apiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI chưa được cấu hình");
        }
        JsonNode body;
        try {
            body = restClient.post()
                    .uri(properties.baseUrl() + "/v1/messages")
                    .header("x-api-key", apiKey)
                    .header("anthropic-version", API_VERSION)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(buildRequest(system, messages, tools))
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException ex) {
            // Chỉ log mã HTTP: thân/header phản hồi có thể chứa nội dung nhạy cảm.
            LOG.warn("Gọi Claude API thất bại: HTTP {}", ex.getStatusCode().value());
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI tạm thời không khả dụng");
        } catch (RestClientException ex) {
            // Không đưa ex.getMessage() vào thông báo: có thể chứa nội dung phản hồi.
            LOG.warn("Gọi Claude API thất bại: {}", ex.getClass().getSimpleName());
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI tạm thời không khả dụng");
        }
        if (body == null) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI trả lời không hợp lệ");
        }
        return parse(body);
    }

    private Map<String, Object> buildRequest(String system, List<ModelMessage> messages, List<ToolSpec> tools) {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("model", properties.model());
        request.put("max_tokens", MAX_TOKENS);
        request.put("system", system);
        List<Map<String, Object>> wireMessages = new ArrayList<>();
        for (ModelMessage message : messages) {
            List<Map<String, Object>> blocks = new ArrayList<>();
            for (ContentBlock block : message.content()) {
                blocks.add(toWire(block));
            }
            wireMessages.add(Map.of("role", message.role(), "content", blocks));
        }
        request.put("messages", wireMessages);
        if (tools != null && !tools.isEmpty()) {
            List<Map<String, Object>> wireTools = new ArrayList<>();
            for (ToolSpec tool : tools) {
                Map<String, Object> spec = new LinkedHashMap<>();
                spec.put("name", tool.name());
                spec.put("description", tool.description());
                spec.put("input_schema", tool.inputSchema());
                wireTools.add(spec);
            }
            request.put("tools", wireTools);
        }
        return request;
    }

    private Map<String, Object> toWire(ContentBlock block) {
        Map<String, Object> wire = new LinkedHashMap<>();
        switch (block) {
            case ContentBlock.Text text -> {
                wire.put("type", "text");
                wire.put("text", text.text());
            }
            case ContentBlock.ToolUse use -> {
                wire.put("type", "tool_use");
                wire.put("id", use.id());
                wire.put("name", use.name());
                wire.put("input", use.input());
            }
            case ContentBlock.ToolResult result -> {
                wire.put("type", "tool_result");
                wire.put("tool_use_id", result.toolUseId());
                wire.put("content", result.content());
                wire.put("is_error", result.isError());
            }
        }
        return wire;
    }

    private ModelReply parse(JsonNode body) {
        List<ContentBlock> content = new ArrayList<>();
        JsonNode blocks = body.path("content");
        if (blocks.isArray()) {
            for (JsonNode block : blocks) {
                String type = block.path("type").asString("");
                if ("text".equals(type)) {
                    content.add(new ContentBlock.Text(block.path("text").asString("")));
                } else if ("tool_use".equals(type)) {
                    JsonNode input = block.hasNonNull("input") ? block.get("input") : mapper.createObjectNode();
                    content.add(new ContentBlock.ToolUse(block.path("id").asString(""),
                            block.path("name").asString(""), input));
                }
                // Loại khối khác (thinking...) bị bỏ qua: vòng lặp chỉ cần text và tool_use.
            }
        }
        return new ModelReply(content, stopReason(body.path("stop_reason").asString("")));
    }

    private static StopReason stopReason(String value) {
        return switch (value) {
            case "end_turn" -> StopReason.END_TURN;
            case "tool_use" -> StopReason.TOOL_USE;
            case "max_tokens" -> StopReason.MAX_TOKENS;
            default -> StopReason.OTHER;
        };
    }
}
