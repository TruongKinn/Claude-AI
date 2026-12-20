package vn.xnk.platform.assistant;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.ModelTypes.ContentBlock;
import vn.xnk.platform.assistant.ModelTypes.ModelMessage;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.StopReason;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

/**
 * Gọi Gemini {@code generateContent} bằng RestClient (không dùng SDK, không thêm dependency).
 *
 * <p>Đã đối chiếu tài liệu ai.google.dev/gemini-api (function calling, thought signatures, Gemini 3.x):
 * <ul>
 *   <li>{@code POST {baseUrl}/v1beta/models/{model}:generateContent}, header {@code x-goog-api-key}.</li>
 *   <li>Body: {@code systemInstruction.parts[].text} (REST nhận cả camelCase và snake_case), {@code contents[]}
 *       với {@code role} là {@code user}/{@code model}, {@code tools[].functionDeclarations[]},
 *       {@code generationConfig.maxOutputTokens=16384} (gồm cả token suy nghĩ nên đặt rộng hơn Claude, nếu không
 *       câu trả lời có thể bị cắt thành rỗng) và {@code generationConfig.thinkingConfig.thinkingLevel="low"}
 *       (tài liệu: hỗ trợ cho dòng Gemini 3 Flash).</li>
 *   <li>Khai báo công cụ dùng {@code parameters} (lược đồ kiểu OpenAPI): các ví dụ trong tài liệu function calling
 *       đều dùng {@code parameters} và tài liệu tra được không nêu {@code parametersJsonSchema} cho REST. Vì vậy
 *       client dùng {@code parameters} và bỏ {@code additionalProperties}, {@code format}, {@code $schema} khỏi
 *       lược đồ trước khi gửi (không chắc được chấp nhận); {@code type}, {@code properties}, {@code required},
 *       {@code enum} (chỉ enum kiểu chuỗi; tập con lược đồ của Gemini không hỗ trợ enum số nguyên), {@code description}, {@code items} được giữ nguyên. Tham số vẫn được
 *       công cụ tự kiểm tra ở phía máy chủ nên việc bỏ các từ khóa này không làm lỏng bảo mật.</li>
 *   <li>Phản hồi: {@code candidates[0].content.parts[]} gồm {@code text}, {@code functionCall{id?,name,args}} và
 *       có thể {@code thought:true} (bỏ qua); {@code finishReason} là STOP kể cả khi có functionCall, nên
 *       có functionCall thì coi là TOOL_USE; MAX_TOKENS giữ nguyên; giá trị khác (SAFETY...) là OTHER.
 *       {@code candidates} rỗng (bị chặn từ prompt) báo DEPENDENCY_UNAVAILABLE với thông báo cố định.</li>
 *   <li>Gemini 3.x: {@code thoughtSignature} nằm cùng part với {@code functionCall} và phải được gửi lại đúng part
 *       đó, đúng thứ tự (với lệnh gọi song song chỉ part đầu có chữ ký). Chữ ký trên part text thường được cố ý bỏ qua, part text rỗng cũng bị bỏ (không gửi lại {@code {"text":""}}). Chữ ký và cờ "model có trả id" được lưu
 *       trong {@link ContentBlock.ToolUse#providerData()} dưới dạng JSON {@code {"thoughtSignature","hasId"}}.</li>
 *   <li>{@code functionResponse} phải có {@code name} khớp và {@code id} khớp {@code functionCall} (nếu model trả
 *       {@code id}); đúng một functionResponse cho mỗi functionCall. Model không trả {@code id} thì client tự
 *       tạo id nội bộ cho vòng lặp nhưng không gửi {@code id} lên Gemini.</li>
 * </ul>
 *
 * <p>Khóa API chỉ nằm ở header, không bao giờ vào log hay thông báo lỗi; lỗi từ Gemini chỉ ghi mã HTTP.
 */
@Component
public class GeminiModelClient implements ModelClient {

    private static final Logger LOG = LoggerFactory.getLogger(GeminiModelClient.class);
    /** Giới hạn này gồm cả token suy nghĩ; đặt rộng để câu trả lời không bị cắt thành rỗng. */
    private static final int MAX_OUTPUT_TOKENS = 16384;
    private static final String THINKING_LEVEL = "low";

    private final RestClient restClient;
    private final AssistantProperties properties;
    private final ObjectMapper mapper;

    @Autowired
    public GeminiModelClient(RestClient.Builder builder, AssistantProperties properties, ObjectMapper mapper) {
        this(builder.requestFactory(factory(properties)).build(), properties, mapper);
    }

    GeminiModelClient(RestClient restClient, AssistantProperties properties, ObjectMapper mapper) {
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
        return "gemini";
    }

    @Override
    public String label() {
        return "Gemini";
    }

    @Override
    public String modelName() {
        return properties.geminiModel();
    }

    @Override
    public boolean configured() {
        return properties.geminiApiKey() != null && !properties.geminiApiKey().isBlank();
    }

    @Override
    public ModelReply complete(String system, List<ModelMessage> messages, List<ToolSpec> tools) {
        if (!configured()) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI chưa được cấu hình");
        }
        JsonNode body;
        try {
            body = restClient.post()
                    .uri(properties.geminiBaseUrl() + "/v1beta/models/" + properties.geminiModel()
                            + ":generateContent")
                    .header("x-goog-api-key", properties.geminiApiKey())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(buildRequest(system, messages, tools))
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException ex) {
            // Chỉ log mã HTTP: thân/header phản hồi có thể chứa nội dung nhạy cảm.
            LOG.warn("Gọi Gemini API thất bại: HTTP {}", ex.getStatusCode().value());
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI tạm thời không khả dụng");
        } catch (RestClientException ex) {
            LOG.warn("Gọi Gemini API thất bại: {}", ex.getClass().getSimpleName());
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI tạm thời không khả dụng");
        }
        if (body == null) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI trả lời không hợp lệ");
        }
        return parse(body);
    }

    private Map<String, Object> buildRequest(String system, List<ModelMessage> messages, List<ToolSpec> tools) {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("systemInstruction", Map.of("parts", List.of(Map.of("text", system))));
        // Tra lại tên/cờ id của lệnh gọi theo id nội bộ để dựng functionResponse khớp.
        Map<String, ContentBlock.ToolUse> calls = new HashMap<>();
        for (ModelMessage message : messages) {
            for (ContentBlock block : message.content()) {
                if (block instanceof ContentBlock.ToolUse use) {
                    calls.put(use.id(), use);
                }
            }
        }
        List<Map<String, Object>> contents = new ArrayList<>();
        for (ModelMessage message : messages) {
            List<Map<String, Object>> parts = new ArrayList<>();
            for (ContentBlock block : message.content()) {
                if (block instanceof ContentBlock.Text text && text.text().isEmpty()) {
                    continue; // Gemini từ chối part text rỗng.
                }
                parts.add(toPart(block, calls));
            }
            contents.add(Map.of("role", "assistant".equals(message.role()) ? "model" : "user", "parts", parts));
        }
        request.put("contents", contents);
        if (tools != null && !tools.isEmpty()) {
            List<Map<String, Object>> declarations = new ArrayList<>();
            for (ToolSpec tool : tools) {
                Map<String, Object> spec = new LinkedHashMap<>();
                spec.put("name", tool.name());
                spec.put("description", tool.description());
                spec.put("parameters", sanitize(tool.inputSchema(), false));
                declarations.add(spec);
            }
            request.put("tools", List.of(Map.of("functionDeclarations", declarations)));
        }
        request.put("generationConfig", Map.of("maxOutputTokens", MAX_OUTPUT_TOKENS,
                "thinkingConfig", Map.of("thinkingLevel", THINKING_LEVEL)));
        return request;
    }

    private Map<String, Object> toPart(ContentBlock block, Map<String, ContentBlock.ToolUse> calls) {
        Map<String, Object> part = new LinkedHashMap<>();
        switch (block) {
            case ContentBlock.Text text -> part.put("text", text.text());
            case ContentBlock.ToolUse use -> {
                JsonNode data = providerData(use.providerData());
                Map<String, Object> call = new LinkedHashMap<>();
                if (data.path("hasId").asBoolean(false)) {
                    call.put("id", use.id());
                }
                call.put("name", use.name());
                call.put("args", use.input() == null ? mapper.createObjectNode() : use.input());
                part.put("functionCall", call);
                String signature = data.path("thoughtSignature").asString("");
                if (!signature.isEmpty()) {
                    part.put("thoughtSignature", signature);
                }
            }
            case ContentBlock.ToolResult result -> {
                ContentBlock.ToolUse call = calls.get(result.toolUseId());
                Map<String, Object> response = new LinkedHashMap<>();
                if (call != null && providerData(call.providerData()).path("hasId").asBoolean(false)) {
                    response.put("id", call.id());
                }
                response.put("name", call != null ? call.name() : "unknown");
                response.put("response", Map.of(result.isError() ? "error" : "result", result.content()));
                part.put("functionResponse", response);
            }
        }
        return part;
    }

    private JsonNode providerData(String raw) {
        if (raw == null || raw.isBlank()) {
            return mapper.createObjectNode();
        }
        try {
            return mapper.readTree(raw);
        } catch (RuntimeException ex) {
            return mapper.createObjectNode();
        }
    }

    /**
     * Bỏ các từ khóa JSON Schema ngoài lược đồ {@code parameters} của Gemini. Tên thuộc tính trong
     * {@code properties} được giữ nguyên dù trùng tên từ khóa.
     */
    private JsonNode sanitize(JsonNode node, boolean propertyMap) {
        if (node == null) {
            return mapper.createObjectNode();
        }
        if (node.isObject()) {
            ObjectNode out = mapper.createObjectNode();
            for (Map.Entry<String, JsonNode> entry : node.properties()) {
                String key = entry.getKey();
                if (!propertyMap && ("additionalProperties".equals(key) || "format".equals(key)
                        || "$schema".equals(key))) {
                    continue;
                }
                out.set(key, sanitize(entry.getValue(), !propertyMap && "properties".equals(key)));
            }
            return out;
        }
        if (node.isArray()) {
            ArrayNode out = mapper.createArrayNode();
            for (JsonNode item : node) {
                out.add(sanitize(item, false));
            }
            return out;
        }
        return node;
    }

    private ModelReply parse(JsonNode body) {
        JsonNode candidates = body.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            // Prompt bị chặn hoặc không có ứng viên: không đưa lý do của nhà cung cấp vào thông báo.
            LOG.warn("Gemini không trả ứng viên nào");
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Trợ lý AI không trả lời được yêu cầu này");
        }
        JsonNode candidate = candidates.get(0);
        List<ContentBlock> content = new ArrayList<>();
        boolean hasCall = false;
        JsonNode parts = candidate.path("content").path("parts");
        if (parts.isArray()) {
            for (JsonNode part : parts) {
                if (part.hasNonNull("functionCall")) {
                    hasCall = true;
                    content.add(toolUse(part));
                } else if (part.hasNonNull("text") && !part.path("thought").asBoolean(false)
                        && !part.path("text").asString("").isEmpty()) {
                    content.add(new ContentBlock.Text(part.path("text").asString("")));
                }
            }
        }
        return new ModelReply(content, stopReason(candidate.path("finishReason").asString(""), hasCall));
    }

    private ContentBlock.ToolUse toolUse(JsonNode part) {
        JsonNode call = part.get("functionCall");
        String providedId = call.path("id").asString("");
        boolean hasId = !providedId.isEmpty();
        String id = hasId ? providedId : "gemini-" + UUID.randomUUID();
        JsonNode args = call.hasNonNull("args") ? call.get("args") : mapper.createObjectNode();
        ObjectNode data = mapper.createObjectNode();
        String signature = part.path("thoughtSignature").asString("");
        if (!signature.isEmpty()) {
            data.put("thoughtSignature", signature);
        }
        data.put("hasId", hasId);
        return new ContentBlock.ToolUse(id, call.path("name").asString(""), args, data.toString());
    }

    private static StopReason stopReason(String finishReason, boolean hasCall) {
        return switch (finishReason) {
            case "STOP", "" -> hasCall ? StopReason.TOOL_USE : StopReason.END_TURN;
            case "MAX_TOKENS" -> StopReason.MAX_TOKENS;
            default -> StopReason.OTHER;
        };
    }
}
