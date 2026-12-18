package vn.xnk.platform.search;

import io.swagger.v3.oas.annotations.Operation;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** {@code POST /api/platform/v1/reindex} (operationId {@code startReindex}, quyền {@code user:manage}). */
@RestController
@RequestMapping("/api/platform/v1")
public class ReindexController {

    private final ReindexJob job;

    public ReindexController(ReindexJob job) {
        this.job = job;
    }

    @PostMapping("/reindex")
    @RequiresPermission("user:manage")
    @Operation(operationId = "startReindex")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public JobRef startReindex() {
        UUID id = job.start().orElseThrow(() ->
                new ApiException(ErrorCode.INVALID_STATE_TRANSITION, "Job reindex-opensearch đang chạy"));
        return new JobRef(id, "QUEUED");
    }

    /** openapi common.yaml JobRef. */
    public record JobRef(UUID id, String status) {
    }
}
