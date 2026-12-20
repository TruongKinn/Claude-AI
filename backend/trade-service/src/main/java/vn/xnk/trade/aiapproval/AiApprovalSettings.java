package vn.xnk.trade.aiapproval;

import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Cấu hình cấp ứng dụng cho AI tự duyệt. Công tắc tổng {@code xnk.ai-approval.enabled} mặc định TẮT và đọc từ biến
 * môi trường {@code AI_APPROVAL_ENABLED}; không ghi giá trị bật vào tệp cấu hình. Danh tính AI là một UUID cố định,
 * không phải người dùng trong master-service nên không đăng nhập được.
 */
@Component
public class AiApprovalSettings {

    /** Danh tính mặc định của bộ duyệt AI (không có người dùng thật nào mang id này). */
    public static final String DEFAULT_APPROVER_ID = "00000000-0000-7000-8000-00000000a1a1";

    static final int MAX_LINES = 50;

    private final boolean enabled;
    private final UUID approverId;
    private final int batchSize;

    public AiApprovalSettings(
            @Value("${xnk.ai-approval.enabled:false}") boolean enabled,
            @Value("${xnk.ai-approval.approver-id:" + DEFAULT_APPROVER_ID + "}") UUID approverId,
            @Value("${xnk.ai-approval.batch-size:50}") int batchSize) {
        this.enabled = enabled;
        this.approverId = approverId;
        this.batchSize = Math.max(1, Math.min(batchSize, 200));
    }

    public boolean enabled() {
        return enabled;
    }

    public UUID approverId() {
        return approverId;
    }

    public int batchSize() {
        return batchSize;
    }
}
