package vn.xnk.platform.assistant;

import java.util.List;
import vn.xnk.platform.assistant.ModelTypes.ModelMessage;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

/** Cổng gọi model ngôn ngữ; tách khỏi nhà cung cấp để vòng lặp tool-use test được bằng bản giả. */
public interface ModelClient {

    /**
     * Gửi hội thoại và danh sách công cụ, nhận một lượt trả lời của model.
     *
     * @throws vn.xnk.common.web.ApiException DEPENDENCY_UNAVAILABLE khi chưa cấu hình khóa hoặc model không khả dụng
     */
    ModelReply complete(String system, List<ModelMessage> messages, List<ToolSpec> tools);
}
