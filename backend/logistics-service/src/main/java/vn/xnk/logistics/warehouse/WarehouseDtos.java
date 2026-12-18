package vn.xnk.logistics.warehouse;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/** Hình dạng JSON theo logistics-service.yaml (schema Warehouse). */
public final class WarehouseDtos {

    private WarehouseDtos() {
    }

    public record Write(
            @NotNull UUID branchId,
            @NotBlank @Size(max = 20) String code,
            @NotBlank @Size(max = 200) String name,
            WarehouseStatus status) {
    }

    public record View(
            UUID id,
            UUID branchId,
            String code,
            String name,
            WarehouseStatus status,
            long version) {
    }
}
