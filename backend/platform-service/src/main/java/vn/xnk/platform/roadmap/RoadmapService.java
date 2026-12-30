package vn.xnk.platform.roadmap;

import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Đọc, nạp kế hoạch, cập nhật và duyệt roadmap. Mọi thay đổi ghi nhật ký kiểm toán. */
@Service
public class RoadmapService {

    private final RoadmapRepository repository;
    private final AuditPublisher audit;

    public RoadmapService(RoadmapRepository repository, AuditPublisher audit) {
        this.repository = repository;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<RoadmapItem> list() {
        return repository.findAll();
    }

    /** Thay toàn bộ kế hoạch: thêm, sửa, và xóa việc không còn trong danh sách (trừ việc đã DONE). */
    @Transactional
    public List<RoadmapItem> replacePlan(AccessContext ctx, List<RoadmapController.PlanItem> plan) {
        Set<String> codes = new HashSet<>();
        for (var item : plan) {
            if (!codes.add(item.code())) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR, "Trùng mã việc: " + item.code());
            }
        }
        for (RoadmapItem existing : repository.findAll()) {
            if (!codes.contains(existing.code()) && existing.status() != RoadmapStatus.DONE) {
                repository.delete(existing.code());
            }
        }
        for (int i = 0; i < plan.size(); i++) {
            repository.upsertPlan(plan.get(i), i);
        }
        publish(ctx, "roadmap.plan", "plan", Map.of("items", plan.size()));
        return repository.findAll();
    }

    @Transactional
    public RoadmapItem updateStatus(AccessContext ctx, String code, RoadmapStatus status, String agent, String note,
            String files) {
        RoadmapItem item = require(code);
        boolean earlierOpen = repository.hasOpenItemBefore(item.phaseNo(), item.batchNo());
        RoadmapRules.checkUpdate(item.status(), status, note, earlierOpen).ifPresent(RoadmapService::reject);
        return save(ctx, "roadmap.status", item, status, agent, note, files);
    }

    @Transactional
    public RoadmapItem review(AccessContext ctx, String code, boolean approve, String comment) {
        RoadmapItem item = require(code);
        RoadmapRules.checkReview(item.status(), approve, comment).ifPresent(RoadmapService::reject);
        // Duyệt: giữ bằng chứng của agent. Trả lại: thay bằng lý do để agent đọc.
        return save(ctx, approve ? "roadmap.approve" : "roadmap.reject", item,
                approve ? RoadmapStatus.DONE : RoadmapStatus.IN_PROGRESS, item.agent(),
                approve ? item.note() : comment, null);
    }

    private RoadmapItem require(String code) {
        return repository.lock(code)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không có việc " + code));
    }

    private RoadmapItem save(AccessContext ctx, String action, RoadmapItem before, RoadmapStatus status,
            String agent, String note, String files) {
        repository.updateStatus(before.code(), status, agent, note, files);
        publish(ctx, action, before.code(), Map.of("status", status.name(), "note", note == null ? "" : note));
        return require(before.code());
    }

    private void publish(AccessContext ctx, String action, String code, Map<String, Object> after) {
        var branchId = ctx.branchIds().stream().sorted().findFirst().orElse(null);
        UUID entityId = UUID.nameUUIDFromBytes(("roadmap:" + code).getBytes(StandardCharsets.UTF_8));
        audit.publish(AuditPublisher.Kind.CHANGE, action, "RoadmapItem", entityId, branchId, null,
                EventEnvelope.Actor.user(ctx.userId(), branchId, null), null, after);
    }

    private static void reject(String reason) {
        throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, reason);
    }
}
