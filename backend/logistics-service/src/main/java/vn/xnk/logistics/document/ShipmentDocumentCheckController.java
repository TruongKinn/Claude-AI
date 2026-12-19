package vn.xnk.logistics.document;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.DocInput;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.Result;
import vn.xnk.logistics.shipment.ShipmentDtos;
import vn.xnk.logistics.shipment.ShipmentService;

/** Kiểm tra bộ chứng từ của lô hàng, theo logistics-service.yaml {@code /shipments/{id}/document-check}. */
@RestController
@RequestMapping("/api/logistics/v1/shipments")
public class ShipmentDocumentCheckController {

    private final ShipmentService shipments;
    private final DocumentRepository documents;
    private final AccessContextResolver resolver;

    public ShipmentDocumentCheckController(ShipmentService shipments, DocumentRepository documents,
            AccessContextResolver resolver) {
        this.shipments = shipments;
        this.documents = documents;
        this.resolver = resolver;
    }

    @GetMapping("/{id}/document-check")
    @RequiresPermission("shipment:read")
    @Transactional(readOnly = true)
    public Result checkShipmentDocuments(@PathVariable UUID id) {
        AccessContext ctx = resolver.current();
        // 404 khi lô ngoài phạm vi; chứng từ cũng lọc theo phạm vi.
        ShipmentDtos.View shipment = shipments.get(ctx, id);
        Specification<Document> spec = ScopeSpecifications.<Document>of(ctx)
                .and((root, query, cb) -> cb.equal(root.get("shipmentId"), id));
        List<DocInput> docs = documents.findAll(spec).stream()
                .map(d -> new DocInput(d.getType(), d.getStatus(), d.getNo()))
                .toList();
        return ShipmentDocumentChecklist.evaluate(shipment.mode(), shipment.status(), shipment.blNo(),
                shipment.awbNo(), docs);
    }
}
