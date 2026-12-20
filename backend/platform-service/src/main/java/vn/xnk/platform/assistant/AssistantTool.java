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
}
