package vn.xnk.trade.order;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import vn.xnk.trade.common.Direction;

/** DTO đơn hàng theo contracts/openapi/trade-service.yaml. Số lượng và tiền là chuỗi thập phân. */
public final class OrderDtos {

    private OrderDtos() {
    }

    public record OrderWrite(
            @NotNull UUID contractId,
            @NotNull LocalDate orderDate,
            @NotEmpty @Valid List<OrderLineWrite> lines,
            /** Tùy chọn. {@code AI_DRAFT} khi form mở từ nháp của Trợ lý; vắng thì là {@code MANUAL}. */
            OrderOrigin origin) {
    }

    public record OrderLineWrite(
            @NotNull UUID productId,
            @NotNull @Pattern(regexp = "^\\d{1,15}(\\.\\d{1,4})?$") String quantity,
            @NotNull @Pattern(regexp = "^-?\\d{1,15}(\\.\\d{1,4})?$") String unitPrice) {
    }

    public record OrderLineView(
            int lineNo,
            UUID productId,
            String productSku,
            String hsCode,
            String unit,
            String quantity,
            String unitPrice,
            String lineTotal) {
    }

    public record OrderView(
            UUID id,
            String no,
            UUID contractId,
            UUID partnerId,
            UUID branchId,
            Direction direction,
            String currency,
            LocalDate orderDate,
            String totalAmount,
            OrderStatus status,
            List<OrderLineView> lines,
            PartnerConfirmation partnerConfirmation,
            String partnerNote,
            Instant partnerRespondedAt,
            long version) {
    }

    public record RejectRequest(@NotBlank @Size(max = 1000) String reason) {
    }

    /** Phản hồi của đối tác; {@code note} bắt buộc với CHANGE_REQUESTED (kiểm ở service). */
    public record PartnerConfirmationWrite(@NotNull PartnerDecision decision, @Size(max = 1000) String note) {
    }

    public record CancelRequest(@Size(max = 1000) String reason) {
    }
}
