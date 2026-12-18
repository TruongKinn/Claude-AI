package vn.xnk.platform.report;

import io.swagger.v3.oas.annotations.Operation;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.report.ReportJobService.DownloadUrl;

/** Báo cáo nền: {@code /report-jobs} (openapi nhóm reports). Chỉ người yêu cầu thấy job của mình. */
@RestController
@RequestMapping("/api/platform/v1")
public class ReportController {

    private static final String BASE = "/api/platform/v1/report-jobs";
    private static final int DEFAULT_LIMIT = 50;

    private final ReportJobService service;
    private final AccessContextResolver resolver;

    public ReportController(ReportJobService service, AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    @GetMapping("/report-jobs")
    @RequiresPermission("report:view")
    @Operation(operationId = "listReportJobs")
    public CursorPage<ReportJobView> listReportJobs(
            @RequestParam(name = "limit", required = false) Integer limit,
            @RequestParam(name = "cursor", required = false) String cursor) {
        int size = limit == null ? DEFAULT_LIMIT : vn.xnk.common.web.CursorPage.normalizeLimit(limit);
        int page = parsePage(cursor);
        List<ReportJob> jobs = service.list(resolver.current().userId(), page, size + 1);
        boolean more = jobs.size() > size;
        List<ReportJobView> items = jobs.stream().limit(size).map(ReportJobView::from).toList();
        return new CursorPage<>(items, more ? String.valueOf(page + 1) : null);
    }

    @PostMapping("/report-jobs")
    @RequiresPermission("report:export")
    @Operation(operationId = "createReportJob")
    public ResponseEntity<ReportJobView> createReportJob(@RequestBody ReportJobWrite body) {
        ReportJob job = service.create(resolver.current(), body.type(), body.params());
        return ResponseEntity.accepted()
                .location(URI.create(BASE + "/" + job.getId()))
                .body(ReportJobView.from(job));
    }

    @GetMapping("/report-jobs/{id}")
    @RequiresPermission("report:view")
    @Operation(operationId = "getReportJob")
    public ReportJobView getReportJob(@PathVariable("id") UUID id) {
        return ReportJobView.from(service.get(resolver.current().userId(), id));
    }

    @GetMapping("/report-jobs/{id}/download-url")
    @RequiresPermission("report:export")
    @Operation(operationId = "getReportDownloadUrl")
    public DownloadUrl getReportDownloadUrl(@PathVariable("id") UUID id) {
        return service.downloadUrl(resolver.current().userId(), id);
    }

    private static int parsePage(String cursor) {
        if (cursor == null) {
            return 0;
        }
        try {
            int page = Integer.parseInt(cursor);
            if (page < 0) {
                throw new NumberFormatException(cursor);
            }
            return page;
        } catch (NumberFormatException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Con trỏ phân trang không hợp lệ");
        }
    }

    /** Yêu cầu xuất báo cáo: loại và bộ lọc (luôn bị thu hẹp theo phạm vi người gọi). */
    public record ReportJobWrite(String type, Map<String, Object> params) {
    }

    /** openapi ReportJob. */
    public record ReportJobView(UUID id, String type, String status, String error, Instant createdAt,
            Instant finishedAt) {

        static ReportJobView from(ReportJob job) {
            return new ReportJobView(job.getId(), job.getType(), job.getStatus().name(), job.getError(),
                    job.getCreatedAt(), job.getFinishedAt());
        }
    }
}
