package vn.xnk.trade.contract;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.net.URI;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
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
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.trade.common.Direction;
import vn.xnk.trade.contract.ContractDtos.ContractView;
import vn.xnk.trade.contract.ContractDtos.ContractWrite;
import vn.xnk.trade.contract.ContractDtos.RejectRequest;
import vn.xnk.trade.contract.ContractService.ContractFilter;

/** Hợp đồng (contracts/openapi/trade-service.yaml). Idempotency-Key do bộ lọc xnk-common kiểm tra. */
@RestController
@RequestMapping("/api/trade/v1/contracts")
public class ContractController {

    private final ContractService contracts;
    private final AccessContextResolver resolver;

    public ContractController(ContractService contracts, AccessContextResolver resolver) {
        this.contracts = contracts;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("contract:read")
    @Operation(operationId = "listContracts")
    public CursorPage<ContractView> list(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) ContractStatus status,
            @RequestParam(required = false) UUID branchId,
            @RequestParam(required = false) UUID partnerId,
            @RequestParam(required = false) Direction direction,
            @RequestParam(required = false) String currency,
            @RequestParam(required = false) LocalDate signedDateFrom,
            @RequestParam(required = false) LocalDate signedDateTo) {
        return contracts.list(resolver.current(),
                new ContractFilter(status, branchId, partnerId, direction, currency, signedDateFrom,
                        signedDateTo),
                cursor, CursorPage.normalizeLimit(limit));
    }

    @PostMapping
    @RequiresPermission("contract:create")
    @Operation(operationId = "createContract")
    public ResponseEntity<ContractView> create(@Valid @RequestBody ContractWrite body) {
        UUID id = Ids.newUuidV7();
        ContractView created = contracts.create(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/trade/v1/contracts/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @GetMapping("/{id}")
    @RequiresPermission("contract:read")
    @Operation(operationId = "getContract")
    public ResponseEntity<ContractView> get(@PathVariable UUID id) {
        ContractView view = contracts.get(resolver.current(), id);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PatchMapping("/{id}")
    @RequiresPermission("contract:update")
    @Operation(operationId = "updateContract")
    public ResponseEntity<ContractView> update(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody ContractWrite body) {
        ContractView updated = contracts.update(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }

    @PostMapping("/{id}/submit")
    @RequiresPermission("contract:submit")
    @Operation(operationId = "submitContract")
    public ResponseEntity<ContractView> submit(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        ContractView view = contracts.submit(resolver.current(), id, ETagSupport.requireVersion(ifMatch));
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PostMapping("/{id}/approve")
    @RequiresPermission("contract:approve")
    @Operation(operationId = "approveContract")
    public ResponseEntity<ContractView> approve(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        ContractView view = contracts.approve(resolver.current(), id, ETagSupport.requireVersion(ifMatch));
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PostMapping("/{id}/reject")
    @RequiresPermission("contract:approve")
    @Operation(operationId = "rejectContract")
    public ResponseEntity<ContractView> reject(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody RejectRequest body) {
        ContractView view = contracts.reject(resolver.current(), id, ETagSupport.requireVersion(ifMatch),
                body.reason());
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PostMapping("/{id}/cancel")
    @RequiresPermission("contract:update")
    @Operation(operationId = "cancelContract")
    public ResponseEntity<ContractView> cancel(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        ContractView view = contracts.cancel(resolver.current(), id, ETagSupport.requireVersion(ifMatch));
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }
}
