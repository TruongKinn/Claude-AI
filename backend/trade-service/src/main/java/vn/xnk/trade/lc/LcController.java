package vn.xnk.trade.lc;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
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
import vn.xnk.trade.lc.LcDtos.LcStatusChange;
import vn.xnk.trade.lc.LcDtos.LetterOfCreditView;
import vn.xnk.trade.lc.LcDtos.LetterOfCreditWrite;
import vn.xnk.trade.lc.LcService.LcFilter;

/** Thư tín dụng (contracts/openapi/trade-service.yaml). Idempotency-Key do bộ lọc xnk-common kiểm tra. */
@RestController
@RequestMapping("/api/trade/v1/letters-of-credit")
public class LcController {

    private final LcService letters;
    private final AccessContextResolver resolver;

    public LcController(LcService letters, AccessContextResolver resolver) {
        this.letters = letters;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("lc:read")
    @Operation(operationId = "listLettersOfCredit")
    public CursorPage<LetterOfCreditView> list(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) LcStatus status,
            @RequestParam(required = false) UUID contractId,
            @RequestParam(required = false) UUID partnerId,
            @RequestParam(required = false) UUID branchId) {
        return letters.list(resolver.current(), new LcFilter(status, contractId, partnerId, branchId), cursor,
                CursorPage.normalizeLimit(limit));
    }

    @PostMapping
    @RequiresPermission("lc:manage")
    @Operation(operationId = "createLetterOfCredit")
    public ResponseEntity<LetterOfCreditView> create(@Valid @RequestBody LetterOfCreditWrite body) {
        UUID id = Ids.newUuidV7();
        LetterOfCreditView created = letters.create(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/trade/v1/letters-of-credit/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @GetMapping("/{id}")
    @RequiresPermission("lc:read")
    @Operation(operationId = "getLetterOfCredit")
    public ResponseEntity<LetterOfCreditView> get(@PathVariable UUID id) {
        LetterOfCreditView view = letters.get(resolver.current(), id);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PutMapping("/{id}")
    @RequiresPermission("lc:manage")
    @Operation(operationId = "updateLetterOfCredit")
    public ResponseEntity<LetterOfCreditView> update(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody LetterOfCreditWrite body) {
        LetterOfCreditView view = letters.update(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PostMapping("/{id}/status")
    @RequiresPermission("lc:manage")
    @Operation(operationId = "changeLetterOfCreditStatus")
    public ResponseEntity<LetterOfCreditView> changeStatus(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody LcStatusChange body) {
        LetterOfCreditView view = letters.changeStatus(resolver.current(), id, ETagSupport.requireVersion(ifMatch),
                body.toStatus(), body.note());
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }
}
