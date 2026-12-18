package vn.xnk.logistics.warehouse;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Hình dạng JSON theo logistics-service.yaml (schemas StockMovementWrite, StockMovement, tồn kho). */
public final class StockDtos {

    private StockDtos() {
    }

    /** Số lượng là chuỗi thập phân theo hợp đồng; IN và OUT dương, ADJUST có thể âm nhưng khác 0. */
    public record MovementWrite(
            @NotNull UUID warehouseId,
            @NotNull UUID productId,
            UUID shipmentId,
            @NotNull StockMovementType type,
            @NotNull BigDecimal quantity,
            @Size(max = 200) String reference) {
    }

    public record MovementView(
            UUID id,
            UUID warehouseId,
            UUID productId,
            UUID shipmentId,
            StockMovementType type,
            String quantity,
            String reference,
            Instant occurredAt,
            UUID createdBy) {
    }

    public record BalanceView(
            UUID warehouseId,
            UUID productId,
            String quantity) {
    }
}
