package vn.xnk.logistics.shipment;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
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
import vn.xnk.logistics.shipment.ShipmentDtos.Container;
import vn.xnk.logistics.shipment.ShipmentDtos.ContainerMilestones;
import vn.xnk.logistics.shipment.ShipmentDtos.FreeTime;
import vn.xnk.logistics.shipment.ShipmentDtos.HistoryView;
import vn.xnk.logistics.shipment.ShipmentDtos.StatusChange;
import vn.xnk.logistics.shipment.ShipmentDtos.View;
import vn.xnk.logistics.shipment.ShipmentDtos.Write;

/** Lô hàng theo logistics-service.yaml, phần /shipments. Tên phương thức khớp operationId (kiểm bởi contract test). */
@RestController
@RequestMapping("/api/logistics/v1/shipments")
public class ShipmentController {

    private final ShipmentService shipments;
    private final AccessContextResolver resolver;

    public ShipmentController(ShipmentService shipments, AccessContextResolver resolver) {
        this.shipments = shipments;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("shipment:read")
    public CursorPage<View> listShipments(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) ShipmentStatus status,
            @RequestParam(required = false) UUID orderId,
            @RequestParam(required = false) ShipmentMode mode,
            @RequestParam(required = false) UUID branchId) {
        return shipments.list(resolver.current(), status, orderId, mode, branchId, cursor,
                CursorPage.normalizeLimit(limit));
    }

    @PostMapping
    @RequiresPermission("shipment:manage")
    public ResponseEntity<View> createShipment(@Valid @RequestBody Write body) {
        UUID id = Ids.newUuidV7();
        View created = shipments.create(resolver.current(), id, body);
        return ResponseEntity.created(URI.create("/api/logistics/v1/shipments/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @GetMapping("/{id}")
    @RequiresPermission("shipment:read")
    public ResponseEntity<View> getShipment(@PathVariable UUID id) {
        View view = shipments.get(resolver.current(), id);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PatchMapping("/{id}")
    @RequiresPermission("shipment:manage")
    public ResponseEntity<View> updateShipment(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody Write body) {
        View updated = shipments.update(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }

    @PostMapping("/{id}/status")
    @RequiresPermission("shipment:manage")
    public ResponseEntity<View> changeShipmentStatus(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody StatusChange body) {
        View changed = shipments.changeStatus(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(changed.version())).body(changed);
    }

    @PutMapping("/{id}/containers")
    @RequiresPermission("shipment:manage")
    public List<Container> setShipmentContainers(@PathVariable UUID id,
            @Valid @RequestBody List<Container> body) {
        return shipments.setContainers(resolver.current(), id, body);
    }

    @PutMapping("/{id}/containers/{containerId}/milestones")
    @RequiresPermission("shipment:manage")
    public Container setContainerMilestones(@PathVariable UUID id, @PathVariable UUID containerId,
            @Valid @RequestBody ContainerMilestones body) {
        return shipments.setContainerMilestones(resolver.current(), id, containerId, body);
    }

    @PutMapping("/{id}/free-time")
    @RequiresPermission("shipment:manage")
    public ResponseEntity<View> setShipmentFreeTime(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody FreeTime body) {
        View updated = shipments.setFreeTime(resolver.current(), id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }

    @GetMapping("/{id}/history")
    @RequiresPermission("shipment:read")
    public List<HistoryView> getShipmentHistory(@PathVariable UUID id) {
        return shipments.history(resolver.current(), id);
    }
}
