package vn.xnk.master.partner;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.master.partner.PartnerDtos.PartnerView;
import vn.xnk.master.partner.PartnerDtos.PartnerWrite;

/** Đối tác (master-service.yaml, tag catalog). Đối tác ngoài phạm vi trả 404 (FR-025). */
@RestController
@RequestMapping("/api/master/v1/partners")
public class PartnerController {

    private final PartnerService partners;
    private final PartnerAnonymizationJob anonymization;
    private final AccessContextResolver resolver;

    public PartnerController(PartnerService partners, PartnerAnonymizationJob anonymization,
            AccessContextResolver resolver) {
        this.partners = partners;
        this.anonymization = anonymization;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("partner:read")
    public CursorPage<PartnerView> listPartners(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) PartnerType type,
            @RequestParam(required = false) String country,
            @RequestParam(required = false) String q) {
        return partners.list(resolver.current(), type, country, q, cursor,
                CursorPage.normalizeLimit(limit));
    }

    @PostMapping
    @RequiresPermission("partner:manage")
    public ResponseEntity<PartnerView> createPartner(@Valid @RequestBody PartnerWrite body) {
        UUID id = Ids.newUuidV7();
        PartnerView created = partners.create(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/master/v1/partners/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @GetMapping("/{id}")
    @RequiresPermission("partner:read")
    public ResponseEntity<PartnerView> getPartner(@PathVariable UUID id) {
        PartnerView view = partners.get(resolver.current(), id);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PatchMapping("/{id}")
    @RequiresPermission("partner:manage")
    public ResponseEntity<PartnerView> updatePartner(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody PartnerWrite body) {
        PartnerView updated = partners.update(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }

    @PostMapping("/{id}/anonymize")
    @RequiresPermission("partner:manage")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public PartnerAnonymizationJob.JobRef anonymizePartnerPersonalData(@PathVariable UUID id) {
        return anonymization.anonymize(resolver.current(), id);
    }
}
