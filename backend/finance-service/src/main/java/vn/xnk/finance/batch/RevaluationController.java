package vn.xnk.finance.batch;

import java.time.Clock;
import java.time.LocalDate;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.finance.common.JobRef;
import vn.xnk.finance.ledger.RevaluationEntry;
import vn.xnk.finance.ledger.RevaluationEntryRepository;

/**
 * Lịch sử và chạy đánh giá lại (finance-service.yaml, revaluations). Chạy đồng bộ trong yêu cầu, trả {@code JobRef}; nếu
 * đang có lần chạy khác thì 409.
 */
@RestController
@RequestMapping("/api/finance/v1/revaluations")
public class RevaluationController {

    public record RevaluationView(UUID id, LocalDate runDate, UUID accountItemId, UUID oldRateId, UUID newRateId,
            String diffBaseAmount, UUID partnerId, UUID branchId, String currency, Instant createdAt) {
    }

    private final RevaluationEntryRepository entries;
    private final ArApRevaluationJob job;
    private final AccessContextResolver resolver;
    private final Clock clock;

    public RevaluationController(RevaluationEntryRepository entries, ArApRevaluationJob job,
            AccessContextResolver resolver, Clock clock) {
        this.entries = entries;
        this.job = job;
        this.resolver = resolver;
        this.clock = clock;
    }

    @GetMapping
    @RequiresPermission("finance:view")
    public OffsetPage<RevaluationView> listRevaluations(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        AccessContext ctx = resolver.current();
        var result = entries.findAllScoped(ctx, PageRequest.of(page, size, Sort.by("runDate").descending()
                .and(Sort.by("id"))));
        return new OffsetPage<>(result.getContent().stream().map(RevaluationController::view).toList(), page, size,
                result.getTotalElements());
    }

    @PostMapping
    @RequiresPermission("finance:revalue")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public JobRef runRevaluation() {
        ArApRevaluationJob.RevaluationRun run = job.run(LocalDate.now(clock));
        if (!run.ran()) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Đang có lần đánh giá lại chạy");
        }
        return new JobRef(Ids.newUuidV7(), "DONE");
    }

    private static RevaluationView view(RevaluationEntry e) {
        return new RevaluationView(e.getId(), e.getRunDate(), e.getAccountItemId(), e.getOldRateId(),
                e.getNewRateId(), e.getDiffBaseAmount().toPlainString(), e.getPartnerId(), e.getBranchId(),
                e.getCurrency(), null);
    }
}
