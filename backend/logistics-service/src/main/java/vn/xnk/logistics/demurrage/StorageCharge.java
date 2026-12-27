package vn.xnk.logistics.demurrage;

import java.time.LocalDate;
import java.util.UUID;

/** Phí lưu ước tính của một container với một loại phí (logistics-service.yaml, schema StorageCharge). */
public record StorageCharge(
        UUID shipmentId,
        String shipmentNo,
        UUID containerId,
        String containerNo,
        StorageKind kind,
        StorageState state,
        LocalDate lastFreeDate,
        Integer daysLeft,
        int chargeableDays,
        String estimatedAmount,
        String currency) {
}
