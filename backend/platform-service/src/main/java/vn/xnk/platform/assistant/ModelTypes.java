package vn.xnk.platform.assistant;

import java.util.List;
import tools.jackson.databind.JsonNode;

/** Kiểu dữ liệu trung lập nhà cung cấp cho vòng lặp tool-use. */
public final class ModelTypes {

    private ModelTypes() {
    }

    /** Một khối nội dung trong tin nhắn. */
    public sealed interface ContentBlock {

        record Text(String text) implements ContentBlock {
        }

        record ToolUse(String id, String name, JsonNode input) implements ContentBlock {
        }

        record ToolResult(String toolUseId, String content, boolean isError) implements ContentBlock {
        }
    }

    /** Tin nhắn; {@code role} là "user" hoặc "assistant". */
    public record ModelMessage(String role, List<ContentBlock> content) {
    }

    /** Mô tả một công cụ; {@code inputSchema} là JSON Schema của tham số. */
    public record ToolSpec(String name, String description, JsonNode inputSchema) {
    }

    public enum StopReason { END_TURN, TOOL_USE, MAX_TOKENS, OTHER }

    public record ModelReply(List<ContentBlock> content, StopReason stopReason) {
    }
}
