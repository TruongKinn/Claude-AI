package vn.xnk.platform.roadmap;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;

/** API màn hình Tiến độ dự án. Quyền user:manage (chỉ QUAN_TRI). {@code {id}} là mã việc, ví dụ M1.1. */
@RestController
@RequestMapping("/api/platform/v1/roadmap")
public class RoadmapController {

    private final RoadmapService service;
    private final AccessContextResolver resolver;

    public RoadmapController(RoadmapService service, AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("user:manage")
    @Operation(operationId = "getRoadmap")
    public Roadmap getRoadmap() {
        return new Roadmap(service.list());
    }

    @PutMapping
    @RequiresPermission("user:manage")
    @Operation(operationId = "replaceRoadmapPlan")
    public Roadmap replaceRoadmapPlan(@Valid @RequestBody Plan plan) {
        return new Roadmap(service.replacePlan(resolver.current(), plan.items()));
    }

    @PutMapping("/items/{id}/status")
    @RequiresPermission("user:manage")
    @Operation(operationId = "updateRoadmapItemStatus")
    public RoadmapItem updateRoadmapItemStatus(@PathVariable("id") String code,
            @Valid @RequestBody StatusUpdate body) {
        return service.updateStatus(resolver.current(), code, body.status(), body.agent(), body.note(),
                body.files());
    }

    @PostMapping("/items/{id}/review")
    @RequiresPermission("user:manage")
    @Operation(operationId = "reviewRoadmapItem")
    public RoadmapItem reviewRoadmapItem(@PathVariable("id") String code, @Valid @RequestBody Review body) {
        return service.review(resolver.current(), code, body.approve(), body.comment());
    }

    public record Roadmap(List<RoadmapItem> items) {
    }

    public record Plan(@NotNull @Size(max = 500) List<@NotNull @Valid PlanItem> items) {
    }

    public record PlanItem(
            @NotBlank @Size(max = 32) String code,
            @Min(1) int phaseNo,
            @NotBlank @Size(max = 200) String phaseName,
            @Min(1) int batchNo,
            @NotBlank @Size(max = 200) String batchName,
            @NotBlank @Size(max = 300) String title,
            @Size(max = 6) List<@NotNull @Pattern(regexp = "master|trade|logistics|finance|platform|frontend") String> services,
            @Size(max = 2000) String criteria) {
    }

    public record StatusUpdate(@NotNull RoadmapStatus status, @Size(max = 100) String agent,
            @Size(max = 2000) String note, @Size(max = 4000) String files) {
    }

    public record Review(@NotNull Boolean approve, @Size(max = 2000) String comment) {
    }
}
