package vn.xnk.trade.aiapproval;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Bật lập lịch chỉ khi AI tự duyệt được bật, để không đổi hành vi của trade-service khi tính năng tắt. */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "xnk.ai-approval.enabled", havingValue = "true")
public class AiApprovalSchedulingConfig {
}
