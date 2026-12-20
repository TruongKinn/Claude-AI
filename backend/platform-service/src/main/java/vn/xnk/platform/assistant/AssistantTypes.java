package vn.xnk.platform.assistant;

import java.util.List;

/** DTO của trợ lý AI. */
public final class AssistantTypes {

    private AssistantTypes() {
    }

    /** Tin trong hội thoại; {@code role} là "user" hoặc "assistant". */
    public record ChatMessage(String role, String content) {
    }

    /** Dấu vết một lần gọi công cụ (không chứa nội dung kết quả). */
    public record ToolCallTrace(String tool, boolean ok) {
    }

    /** Một lần gọi công cụ để kiểm toán: tên, thành công/lỗi và tham số do model đưa vào (không có kết quả). */
    public record AuditedCall(String tool, boolean ok, String input) {
    }

    public record ChatAnswer(String reply, List<ToolCallTrace> toolCalls) {
    }
}
