package vn.xnk.logistics.document;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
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
import vn.xnk.common.web.ETagSupport;
import vn.xnk.logistics.document.DocumentDtos.FileView;
import vn.xnk.logistics.document.DocumentDtos.PartnerWrite;
import vn.xnk.logistics.document.DocumentDtos.View;

/**
 * Đối tác tự nộp chứng từ theo logistics-service.yaml, phần /partner-documents. Đọc, tải xuống và duyệt vẫn đi qua
 * /documents. Tên phương thức khớp operationId (kiểm bởi contract test).
 */
@RestController
@RequestMapping("/api/logistics/v1/partner-documents")
public class PartnerDocumentController {

    private final DocumentService documents;
    private final AccessContextResolver resolver;

    public PartnerDocumentController(DocumentService documents, AccessContextResolver resolver) {
        this.documents = documents;
        this.resolver = resolver;
    }

    @PostMapping
    @RequiresPermission("document:partner_submit")
    public ResponseEntity<View> createPartnerDocument(@Valid @RequestBody PartnerWrite body) {
        UUID id = Ids.newUuidV7();
        View created = documents.createByPartner(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/logistics/v1/documents/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @PostMapping("/{id}/files")
    @RequiresPermission("document:partner_submit")
    public ResponseEntity<FileView> uploadPartnerDocumentFile(@PathVariable UUID id,
            @RequestParam("file") MultipartFile file) {
        FileView uploaded = documents.uploadFileByPartner(resolver.current(), id, file);
        return ResponseEntity.created(URI.create("/api/logistics/v1/documents/" + id + "/files/" + uploaded.id()))
                .body(uploaded);
    }

    @PostMapping("/{id}/submit")
    @RequiresPermission("document:partner_submit")
    public ResponseEntity<View> submitPartnerDocument(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        View submitted = documents.submitByPartner(resolver.current(), id, ETagSupport.requireVersion(ifMatch));
        return ResponseEntity.ok().eTag(ETagSupport.etag(submitted.version())).body(submitted);
    }
}
