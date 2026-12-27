package vn.xnk.trade.jobs;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.jobs.JobAdminService;
import vn.xnk.common.jobs.JobRunQuery;
import vn.xnk.common.jobs.JobRunService;
import vn.xnk.common.jobs.JobRunStatus;
import vn.xnk.common.jobs.JobRunView;
import vn.xnk.common.jobs.JobScheduleChange;
import vn.xnk.common.jobs.JobScheduleService;
import vn.xnk.common.jobs.JobScheduleUpdate;
import vn.xnk.common.jobs.JobScheduleView;
import vn.xnk.common.jobs.JobSummary;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.OffsetPage;

/**
 * Màn hình cấu hình job của trade-service: danh sách và tóm tắt, lịch sử chạy có lọc, "Chạy ngay" (nếu job cho
 * phép), và sửa lịch cùng lịch sử thay đổi lịch. Mọi endpoint yêu cầu quyền {@code user:manage} (chỉ QUAN_TRI).
 */
@RestController
@RequestMapping("/api/trade/v1/jobs")
public class JobRunController {

    private final JobAdminService admin;
    private final JobRunService jobRuns;
    private final JobScheduleService schedules;
    private final AccessContextResolver resolver;

    public JobRunController(JobAdminService admin, JobRunService jobRuns, JobScheduleService schedules,
            AccessContextResolver resolver) {
        this.admin = admin;
        this.jobRuns = jobRuns;
        this.schedules = schedules;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("user:manage")
    @Operation(operationId = "listJobs")
    public List<JobSummary> listJobs() {
        return admin.list();
    }

    @GetMapping("/{name}/summary")
    @RequiresPermission("user:manage")
    @Operation(operationId = "summary")
    public JobSummary summary(@PathVariable String name) {
        return admin.summary(name);
    }

    /** Lịch sử chạy. Lọc: status (RUNNING, SUCCESS, FAILED, SKIPPED), from và to (ISO-8601, theo started_at). */
    @GetMapping("/{name}/runs")
    @RequiresPermission("user:manage")
    @Operation(operationId = "listRuns")
    public OffsetPage<JobRunView> listRuns(@PathVariable String name,
            @RequestParam(required = false) JobRunStatus status,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return admin.history(new JobRunQuery(name, status, from, to, page, size));
    }

    @PostMapping("/{name}/runs")
    @RequiresPermission("user:manage")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(operationId = "runNow")
    public JobRunView runNow(@PathVariable String name) {
        return jobRuns.runManually(name, String.valueOf(resolver.current().userId()));
    }

    @GetMapping("/{name}/schedule")
    @RequiresPermission("user:manage")
    @Operation(operationId = "schedule")
    public JobScheduleView schedule(@PathVariable String name) {
        return schedules.view(name);
    }

    @PutMapping("/{name}/schedule")
    @RequiresPermission("user:manage")
    @Operation(operationId = "updateSchedule")
    public JobScheduleView updateSchedule(@PathVariable String name, @Valid @RequestBody JobScheduleUpdate body) {
        return schedules.update(name, body.cron().trim(), body.timeZone().trim(), body.enabled(), body.reason(),
                String.valueOf(resolver.current().userId()));
    }

    @GetMapping("/{name}/schedule/history")
    @RequiresPermission("user:manage")
    @Operation(operationId = "scheduleHistory")
    public OffsetPage<JobScheduleChange> scheduleHistory(@PathVariable String name,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return admin.scheduleHistory(name, page, size);
    }
}
