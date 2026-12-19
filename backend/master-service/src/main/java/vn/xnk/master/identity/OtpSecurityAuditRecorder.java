package vn.xnk.master.identity;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.event.EventEnvelope;

/**
 * Ghi nhật ký kiểm toán cho việc bật/tắt OTP. Thay đổi nằm ở Keycloak (không phải DB), nên thực thể là một UUID cố
 * định đại diện cho cài đặt. {@link AuditPublisher} cần transaction đang mở, nên bước này chạy trong transaction riêng
 * sau khi Keycloak đã cập nhật xong.
 */
@Component
public class OtpSecurityAuditRecorder {

    static final UUID SETTING_ID = UUID.nameUUIDFromBytes("xnk:security:otp".getBytes(StandardCharsets.UTF_8));
    static final String ACTION = "security.otp.updated";
    static final String ENTITY_TYPE = "SecurityOtpSetting";

    private final AuditPublisher publisher;

    public OtpSecurityAuditRecorder(AuditPublisher publisher) {
        this.publisher = publisher;
    }

    @Transactional
    public void record(EventEnvelope.Actor actor, Map<String, Object> before, Map<String, Object> after) {
        publisher.publish(AuditPublisher.Kind.CHANGE, ACTION, ENTITY_TYPE, SETTING_ID, null, null, actor,
                before, after);
    }
}
