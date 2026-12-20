package vn.xnk.platform.assistant;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.assistant.AssistantTypes.AuditedCall;

/** Ghi audit.entry (ACCESS) cho mỗi lần hỏi trợ lý; bean riêng để {@code @Transactional} có hiệu lực qua proxy. */
@Component
public class AssistantAudit {

    static final int MAX_QUESTION_CHARS = 500;

    private final AuditPublisher publisher;

    public AssistantAudit(AuditPublisher publisher) {
        this.publisher = publisher;
    }

    /** Ghi câu hỏi (cắt 500 ký tự) nhà cung cấp, model và từng lần gọi công cụ (tên, tham số đã cắt, thành công/lỗi); không ghi token hay nội dung kết quả công cụ. */
    @Transactional
    public void record(AccessContext ctx, String question, List<AuditedCall> calls, String provider,
            String model) {
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("question", question.length() > MAX_QUESTION_CHARS ? question.substring(0, MAX_QUESTION_CHARS) : question);
        after.put("provider", provider);
        after.put("model", model);
        after.put("tools", calls.stream()
                .map(c -> Map.of("tool", c.tool(), "ok", c.ok(), "input", c.input() == null ? "" : c.input()))
                .toList());
        var branchId = ctx.branchIds().stream().sorted().findFirst().orElse(null);
        publisher.publish(AuditPublisher.Kind.ACCESS, "assistant.chat", "AssistantQuery", Ids.newUuidV7(), branchId,
                null, EventEnvelope.Actor.user(ctx.userId(), branchId, null), null, after);
    }
}
