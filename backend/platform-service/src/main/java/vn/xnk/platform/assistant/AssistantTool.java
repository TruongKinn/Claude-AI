package vn.xnk.platform.assistant;

import tools.jackson.databind.JsonNode;

/** Một công cụ chỉ đọc mà model được phép gọi. */
public interface AssistantTool {

    String name();

    String description();

    /** JSON Schema của tham số (type object, additionalProperties false). */
    JsonNode inputSchema();

    /**
     * Thực thi bằng token của người dùng.
     *
     * @throws IllegalArgumentException khi tham số sai (không gọi service đích)
     */
    String execute(JsonNode input, String bearerToken);

    /**
     * Chuỗi ghi vào audit thay cho tham số thô (chưa cắt). Mặc định ghi nguyên; công cụ có dữ liệu nhạy cảm
     * (dòng hàng, giá) ghi đè để chỉ giữ độ dài.
     */
    default String auditInput(String rawInput) {
        return rawInput;
    }

    /** Nháp đơn hàng nằm trong kết quả công cụ (nếu có); mặc định không có. */
    default AssistantTypes.DraftOrder extractDraft(String output) {
        return null;
    }
}
