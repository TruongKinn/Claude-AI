package vn.xnk.logistics.demurrage;

import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.CursorPage;

/** Phí lưu container theo logistics-service.yaml. Tên phương thức khớp operationId (kiểm bởi contract test). */
@RestController
@RequestMapping("/api/logistics/v1")
public class StorageChargeController {

    private final StorageChargeService charges;
    private final AccessContextResolver resolver;

    public StorageChargeController(StorageChargeService charges, AccessContextResolver resolver) {
        this.charges = charges;
        this.resolver = resolver;
    }

    @GetMapping("/shipments/{id}/storage-charges")
    @RequiresPermission("shipment:read")
    public List<StorageCharge> getShipmentStorageCharges(@PathVariable UUID id) {
        return charges.forShipment(resolver.current(), id);
    }

    @GetMapping("/storage-risks")
    @RequiresPermission("shipment:read")
    public List<StorageCharge> listStorageRisks(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) UUID branchId) {
        return charges.risks(resolver.current(), branchId, CursorPage.normalizeLimit(limit));
    }
}
