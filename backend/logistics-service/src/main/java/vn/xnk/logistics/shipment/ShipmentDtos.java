package vn.xnk.logistics.shipment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Hình dạng JSON theo logistics-service.yaml (schemas ShipmentWrite, Shipment, Container, StatusHistoryEntry). */
public final class ShipmentDtos {

    private ShipmentDtos() {
    }

    public record Write(
            @NotNull UUID orderId,
            @NotNull ShipmentMode mode,
            @Size(max = 100) String carrier,
            @Size(max = 50) String blNo,
            @Size(max = 50) String awbNo,
            Instant etd,
            Instant eta) {
    }

    public record StatusChange(
            @NotNull ShipmentStatus toStatus,
            @Size(max = 1000) String note) {
    }

    public record Container(
            @NotBlank @Size(max = 20) String containerNo,
            @Size(max = 10) String type,
            @Size(max = 30) String sealNo) {
    }

    public record View(
            UUID id,
            String no,
            UUID orderId,
            ShipmentMode mode,
            String carrier,
            String blNo,
            String awbNo,
            Instant etd,
            Instant eta,
            Instant atd,
            Instant ata,
            ShipmentStatus status,
            UUID branchId,
            UUID partnerId,
            List<Container> containers,
            long version) {
    }

    public record HistoryView(
            ShipmentStatus fromStatus,
            ShipmentStatus toStatus,
            UUID actorId,
            String reason,
            Instant at) {
    }
}
