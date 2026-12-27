package vn.xnk.logistics.shipment;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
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

    /** {@code id} và hai mốc ngày chỉ đọc: client gửi lên thì bị bỏ qua (mốc ngày sửa qua endpoint milestones). */
    public record Container(
            @NotBlank @Size(max = 20) String containerNo,
            @Size(max = 10) String type,
            @Size(max = 30) String sealNo,
            @JsonProperty(access = JsonProperty.Access.READ_ONLY) UUID id,
            @JsonProperty(access = JsonProperty.Access.READ_ONLY) LocalDate gateOutDate,
            @JsonProperty(access = JsonProperty.Access.READ_ONLY) LocalDate emptyReturnedDate) {

        public Container(String containerNo, String type, String sealNo) {
            this(containerNo, type, sealNo, null, null, null);
        }
    }

    /** Ngày miễn phí null: không theo dõi loại phí đó. Đơn giá là chuỗi thập phân, tối đa 4 số lẻ. */
    public record FreeTime(
            @Min(0) @Max(90) Integer demurrageFreeDays,
            @Min(0) @Max(90) Integer detentionFreeDays,
            String demurrageDailyRate,
            String detentionDailyRate,
            @Pattern(regexp = "[A-Z]{3}") String currency) {
    }

    public record ContainerMilestones(LocalDate gateOutDate, LocalDate emptyReturnedDate) {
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
            FreeTime freeTime,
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
