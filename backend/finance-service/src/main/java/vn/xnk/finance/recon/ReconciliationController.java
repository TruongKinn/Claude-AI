package vn.xnk.finance.recon;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.OffsetPage;

/** Đối soát tệp theo finance-service.yaml. Yêu cầu có Idempotency-Key (xem application.yml). */
@RestController
@RequestMapping("/api/finance/v1/reconciliation-files")
public class ReconciliationController {

    public record ReconciliationFileView(UUID id, String fileName, String sha256, int totalRows, int matchedRows,
            String status, Instant createdAt) {

        static ReconciliationFileView of(ReconciliationFile f) {
            return new ReconciliationFileView(f.getId(), f.getFileName(), f.getSha256(), f.getTotalRows(),
                    f.getMatchedRows(), f.getStatus(), f.getCreatedAt());
        }
    }

    private final ReconciliationService service;
    private final ReconciliationFileRepository files;
    private final AccessContextResolver resolver;

    public ReconciliationController(ReconciliationService service, ReconciliationFileRepository files,
            AccessContextResolver resolver) {
        this.service = service;
        this.files = files;
        this.resolver = resolver;
    }

    @PostMapping(consumes = "multipart/form-data")
    @RequiresPermission("payment:record")
    public ResponseEntity<ReconciliationFileView> uploadReconciliationFile(@RequestParam("file") MultipartFile file)
            throws IOException {
        AccessContext ctx = resolver.current();
        ReconciliationFile saved = service.importFile(ctx, file.getOriginalFilename(), file.getInputStream());
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(ReconciliationFileView.of(saved));
    }

    @GetMapping
    @RequiresPermission("finance:view")
    public OffsetPage<ReconciliationFileView> listReconciliationFiles(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        var result = files.findAllScoped(resolver.current(), PageRequest.of(page, size,
                Sort.by("createdAt").descending().and(Sort.by("id"))));
        return new OffsetPage<>(result.getContent().stream().map(ReconciliationFileView::of).toList(), page, size,
                result.getTotalElements());
    }
}
