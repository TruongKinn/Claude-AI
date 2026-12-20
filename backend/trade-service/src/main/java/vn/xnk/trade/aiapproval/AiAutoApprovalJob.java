package vn.xnk.trade.aiapproval;

import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Quét định kỳ các đơn chờ duyệt rồi đưa cho {@link AiAutoApprovalService}. Chỉ tạo bean khi
 * {@code xnk.ai-approval.enabled=true}; mặc định tắt. Không có endpoint HTTP nào kích hoạt việc duyệt của AI, nên
 * một đoạn chat hay một request bên ngoài không thể tự gọi nó.
 */
@Component
@ConditionalOnProperty(name = "xnk.ai-approval.enabled", havingValue = "true")
public class AiAutoApprovalJob {

    private static final Logger log = LoggerFactory.getLogger(AiAutoApprovalJob.class);

    private final AiAutoApprovalService service;
    private final AiApprovalStore store;
    private final AiApprovalSettings settings;
    private final Clock clock;

    public AiAutoApprovalJob(AiAutoApprovalService service, AiApprovalStore store, AiApprovalSettings settings,
            Clock clock) {
        this.service = service;
        this.store = store;
        this.settings = settings;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${xnk.ai-approval.sweep-interval-ms:60000}",
            initialDelayString = "${xnk.ai-approval.sweep-initial-delay-ms:30000}")
    public void sweep() {
        List<UUID> ids = store.candidateOrderIds(clock.instant().minus(AiAutoApprovalService.SKIP_RECHECK),
                settings.batchSize());
        int approved = 0;
        for (UUID id : ids) {
            try {
                if (service.process(id).result() == AiAutoApprovalService.Result.APPROVED) {
                    approved++;
                }
            } catch (RuntimeException ex) {
                // Đóng khi lỗi: đơn giữ nguyên chờ duyệt tay. Không ghi nội dung đơn vào log.
                log.warn("AI tự duyệt: bỏ qua đơn {} do lỗi {}", id, ex.getClass().getSimpleName());
            }
        }
        if (!ids.isEmpty()) {
            log.info("AI tự duyệt: xét {} đơn, duyệt {}", ids.size(), approved);
        }
    }
}
