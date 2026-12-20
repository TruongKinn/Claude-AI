package vn.xnk.platform.assistant;

import java.util.List;
import vn.xnk.platform.assistant.ModelTypes.ModelMessage;
import vn.xnk.platform.assistant.ModelTypes.ModelReply;
import vn.xnk.platform.assistant.ModelTypes.ToolSpec;

/** Cổng gọi model ngôn ngữ của một nhà cung cấp; tách khỏi nhà cung cấp để vòng lặp tool-use test được bằng bản giả. */
public interface ModelClient {

    /** Mã nhà cung cấp, ổn định (ví dụ {@code claude}, {@code gemini}); dùng trong API và audit. */
    String id();

    /** Tên hiển thị cho người dùng. */
    String label();

    /** Mã model đang cấu hình. */
    String modelName();

    /** Đã có khóa API (khác rỗng) hay chưa; chưa có thì nhà cung cấp không khả dụng. */
    boolean configured();

    /**
     * Gửi hội thoại và danh sách công cụ, nhận một lượt trả lời của model.
     *
     * @throws vn.xnk.common.web.ApiException DEPENDENCY_UNAVAILABLE khi chưa cấu hình khóa hoặc model không khả dụng
     */
    ModelReply complete(String system, List<ModelMessage> messages, List<ToolSpec> tools);
}
