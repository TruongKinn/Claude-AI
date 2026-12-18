package vn.xnk.master.branch;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.master.branch.BranchDtos.BranchView;
import vn.xnk.master.branch.BranchDtos.BranchWrite;

/** Chi nhánh (master-service.yaml, tag catalog). Danh sách bị giới hạn theo phạm vi chi nhánh. */
@Validated
@RestController
@RequestMapping("/api/master/v1/branches")
public class BranchController {

    private final BranchService branches;
    private final AccessContextResolver resolver;

    public BranchController(BranchService branches, AccessContextResolver resolver) {
        this.branches = branches;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("partner:read")
    public OffsetPage<BranchView> listBranches(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "50") @Min(1) @Max(200) int size) {
        return branches.list(resolver.current(), page, size);
    }

    @PostMapping
    @RequiresPermission("branch:manage")
    public ResponseEntity<BranchView> createBranch(@Valid @RequestBody BranchWrite body) {
        UUID id = Ids.newUuidV7();
        BranchView created = branches.create(id, body);
        return ResponseEntity.created(URI.create("/api/master/v1/branches/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @PatchMapping("/{id}")
    @RequiresPermission("branch:manage")
    public ResponseEntity<BranchView> updateBranch(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody BranchWrite body) {
        BranchView updated = branches.update(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }
}
