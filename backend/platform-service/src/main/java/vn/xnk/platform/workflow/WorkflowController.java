package vn.xnk.platform.workflow;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.platform.workflow.DefinitionService.CalendarWrite;
import vn.xnk.platform.workflow.DefinitionService.DefinitionView;
import vn.xnk.platform.workflow.WorkflowService.Action;
import vn.xnk.platform.workflow.WorkflowService.InstanceView;
import vn.xnk.platform.workflow.definition.WorkflowDefinition;

/**
 * Quy trình xuyên chi nhánh. Thao tác trên bước đòi {@code workflow:read} ở đây, còn quyền nghiệp vụ và phạm vi
 * chi nhánh của từng bước được {@link WorkflowService} kiểm.
 */
@Validated
@RestController
@RequestMapping("/api/platform/v1/workflows")
public class WorkflowController {

    public record ActionRequest(String reason) {
    }

    private final DefinitionService definitions;
    private final WorkflowService workflows;
    private final AccessContextResolver resolver;

    public WorkflowController(DefinitionService definitions, WorkflowService workflows,
            AccessContextResolver resolver) {
        this.definitions = definitions;
        this.workflows = workflows;
        this.resolver = resolver;
    }

    @GetMapping("/definitions")
    @Operation(operationId = "listWorkflowDefinitions")
    @RequiresPermission("workflow:publish")
    public OffsetPage<DefinitionView> listWorkflowDefinitions(@RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return definitions.list(page, size);
    }

    @PostMapping("/definitions")
    @Operation(operationId = "createWorkflowDefinition")
    @RequiresPermission("workflow:publish")
    public ResponseEntity<DefinitionView> createWorkflowDefinition(@RequestBody WorkflowDefinition body) {
        DefinitionView created = definitions.create(body, resolver.current().userId());
        return ResponseEntity.created(URI.create("/api/platform/v1/workflows/definitions/" + created.id()))
                .body(created);
    }

    @PostMapping("/definitions/{id}/publish")
    @Operation(operationId = "publishWorkflowDefinition")
    @RequiresPermission("workflow:publish")
    public DefinitionView publishWorkflowDefinition(@PathVariable UUID id) {
        return definitions.publish(id);
    }

    @PutMapping("/calendars/{country}")
    @Operation(operationId = "putWorkflowCalendar")
    @RequiresPermission("workflow:publish")
    public ResponseEntity<Void> putWorkflowCalendar(@PathVariable String country, @RequestBody CalendarWrite body) {
        definitions.putCalendar(country, body);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/instances")
    @Operation(operationId = "listWorkflowInstances")
    @RequiresPermission("workflow:read")
    public List<InstanceView> listWorkflowInstances(@RequestParam UUID orderId) {
        return workflows.findByOrder(orderId, resolver.current());
    }

    @GetMapping("/instances/{id}")
    @Operation(operationId = "getWorkflowInstance")
    @RequiresPermission("workflow:read")
    public InstanceView getWorkflowInstance(@PathVariable UUID id) {
        return workflows.view(id, resolver.current());
    }

    @PostMapping("/instances/{id}/nodes/{nodeId}/complete")
    @Operation(operationId = "completeWorkflowNode")
    @RequiresPermission("workflow:read")
    public InstanceView completeWorkflowNode(@PathVariable UUID id, @PathVariable String nodeId) {
        return workflows.act(id, nodeId, Action.COMPLETE, null, resolver.current());
    }

    @PostMapping("/instances/{id}/nodes/{nodeId}/reject")
    @Operation(operationId = "rejectWorkflowNode")
    @RequiresPermission("workflow:read")
    public InstanceView rejectWorkflowNode(@PathVariable UUID id, @PathVariable String nodeId,
            @RequestBody ActionRequest body) {
        return workflows.act(id, nodeId, Action.REJECT, body.reason(), resolver.current());
    }

    @PostMapping("/instances/{id}/nodes/{nodeId}/pause")
    @Operation(operationId = "pauseWorkflowNode")
    @RequiresPermission("workflow:read")
    public InstanceView pauseWorkflowNode(@PathVariable UUID id, @PathVariable String nodeId,
            @RequestBody ActionRequest body) {
        return workflows.act(id, nodeId, Action.PAUSE, body.reason(), resolver.current());
    }

    @PostMapping("/instances/{id}/nodes/{nodeId}/resume")
    @Operation(operationId = "resumeWorkflowNode")
    @RequiresPermission("workflow:read")
    public InstanceView resumeWorkflowNode(@PathVariable UUID id, @PathVariable String nodeId) {
        return workflows.act(id, nodeId, Action.RESUME, null, resolver.current());
    }
}
