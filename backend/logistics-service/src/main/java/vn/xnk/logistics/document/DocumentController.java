package vn.xnk.logistics.document;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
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
import org.springframework.web.multipart.MultipartFile;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.logistics.document.DocumentDtos.DownloadUrl;
import vn.xnk.logistics.document.DocumentDtos.FileView;
import vn.xnk.logistics.document.DocumentDtos.HistoryView;
import vn.xnk.logistics.document.DocumentDtos.Reject;
import vn.xnk.logistics.document.DocumentDtos.View;
import vn.xnk.logistics.document.DocumentDtos.Write;

/** Chứng từ theo logistics-service.yaml, phần /documents. Tên phương thức khớp operationId (kiểm bởi contract test). */
@RestController
@RequestMapping("/api/logistics/v1/documents")
public class DocumentController {

    private final DocumentService documents;
    private final AccessContextResolver resolver;

    public DocumentController(DocumentService documents, AccessContextResolver resolver) {
        this.documents = documents;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("document:read")
    public CursorPage<View> listDocuments(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) DocumentType type,
            @RequestParam(required = false) DocumentStatus status,
            @RequestParam(required = false) UUID orderId,
            @RequestParam(required = false) UUID shipmentId,
            @RequestParam(required = false) UUID branchId) {
        return documents.list(resolver.current(), type, status, orderId, shipmentId, branchId, cursor,
                CursorPage.normalizeLimit(limit));
    }

    @PostMapping
    @RequiresPermission("document:create")
    public ResponseEntity<View> createDocument(@Valid @RequestBody Write body) {
        UUID id = Ids.newUuidV7();
        View created = documents.create(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/logistics/v1/documents/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @GetMapping("/{id}")
    @RequiresPermission("document:read")
    public ResponseEntity<View> getDocument(@PathVariable UUID id) {
        View view = documents.get(resolver.current(), id);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PatchMapping("/{id}")
    @RequiresPermission("document:update")
    public ResponseEntity<View> updateDocument(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody Write body) {
        View updated = documents.update(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }

    @PostMapping("/{id}/files")
    @RequiresPermission("document:update")
    public ResponseEntity<FileView> uploadDocumentFile(@PathVariable UUID id,
            @RequestParam("file") MultipartFile file) {
        FileView uploaded = documents.uploadFile(resolver.current(), id, file);
        return ResponseEntity.created(URI.create("/api/logistics/v1/documents/" + id + "/files/" + uploaded.id()))
                .body(uploaded);
    }

    @GetMapping("/{id}/files/{fileId}/download-url")
    @RequiresPermission("document:download")
    public DownloadUrl getDocumentFileDownloadUrl(@PathVariable UUID id, @PathVariable UUID fileId) {
        return documents.downloadUrl(resolver.current(), id, fileId);
    }

    @PostMapping("/{id}/submit")
    @RequiresPermission("document:submit")
    public ResponseEntity<View> submitDocument(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        View submitted = documents.submit(resolver.current(), id, ETagSupport.requireVersion(ifMatch));
        return ResponseEntity.ok().eTag(ETagSupport.etag(submitted.version())).body(submitted);
    }

    @PostMapping("/{id}/approve")
    @RequiresPermission("document:approve")
    public ResponseEntity<View> approveDocument(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        View approved = documents.approve(resolver.current(), id, ETagSupport.requireVersion(ifMatch));
        return ResponseEntity.ok().eTag(ETagSupport.etag(approved.version())).body(approved);
    }

    @PostMapping("/{id}/reject")
    @RequiresPermission("document:approve")
    public ResponseEntity<View> rejectDocument(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody Reject body) {
        View rejected = documents.reject(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body.reason());
        return ResponseEntity.ok().eTag(ETagSupport.etag(rejected.version())).body(rejected);
    }

    @GetMapping("/{id}/history")
    @RequiresPermission("document:read")
    public List<HistoryView> getDocumentHistory(@PathVariable UUID id) {
        return documents.history(resolver.current(), id);
    }
}
