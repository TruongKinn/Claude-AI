package vn.xnk.platform.assistant;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.UUID;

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

    /** Nhà cung cấp trong danh sách cho giao diện; {@code defaultProvider} null khi chưa có khóa nào. */
    public record ProvidersResponse(List<ModelTypes.ProviderInfo> providers, String defaultProvider) {
    }

    /** Một dòng hàng của nháp; {@code unitPrice}/{@code lineTotal} null khi người dùng chưa nêu giá. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DraftOrderLine(String productId, String quantity, String unitPrice, String lineTotal) {
    }

    /**
     * Nháp đơn hàng do trợ lý soạn (chỉ đọc, không lưu ở backend). Khớp {@code OrderWrite} cộng phần hiển thị;
     * {@code missingFields} không rỗng thì chưa đủ để tạo đơn.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DraftOrder(String contractId, String contractNo, String orderDate, String partnerId,
            String branchId, String currency, String direction, List<DraftOrderLine> lines, String totalAmount,
            List<String> missingFields) {
    }

    /** {@code provider} là mã nhà cung cấp đã trả lời; {@code draft} chỉ có khi công cụ draft_order trả nháp. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ChatAnswer(String reply, List<ToolCallTrace> toolCalls, String provider, DraftOrder draft,
            UUID conversationId) {

        public ChatAnswer(String reply, List<ToolCallTrace> toolCalls, String provider, DraftOrder draft) {
            this(reply, toolCalls, provider, draft, null);
        }

        public ChatAnswer(String reply, List<ToolCallTrace> toolCalls, String provider) {
            this(reply, toolCalls, provider, null, null);
        }

        public ChatAnswer withConversationId(UUID id) {
            return new ChatAnswer(reply, toolCalls, provider, draft, id);
        }
    }
}
