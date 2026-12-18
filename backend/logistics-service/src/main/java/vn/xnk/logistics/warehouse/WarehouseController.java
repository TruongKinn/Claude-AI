package vn.xnk.logistics.warehouse;

import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.logistics.warehouse.WarehouseDtos.View;
import vn.xnk.logistics.warehouse.WarehouseDtos.Write;

/** Kho theo logistics-service.yaml, phần /warehouses. */
@RestController
@RequestMapping("/api/logistics/v1/warehouses")
public class WarehouseController {

    private final WarehouseService warehouses;
    private final AccessContextResolver resolver;

    public WarehouseController(WarehouseService warehouses, AccessContextResolver resolver) {
        this.warehouses = warehouses;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("warehouse:read")
    public OffsetPage<View> listWarehouses(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return warehouses.list(resolver.current(), page, size);
    }

    @PostMapping
    @RequiresPermission("shipment:manage")
    public ResponseEntity<View> createWarehouse(@Valid @RequestBody Write body) {
        var id = Ids.newUuidV7();
        View created = warehouses.create(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/logistics/v1/warehouses/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }
}
