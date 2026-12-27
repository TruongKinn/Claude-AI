package vn.xnk.trade.lc;

import com.fasterxml.jackson.annotation.JsonInclude;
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
import vn.xnk.trade.common.Direction;

/** DTO của L/C theo contracts/openapi/trade-service.yaml. Tiền và tỷ lệ là chuỗi thập phân. */
public final class LcDtos {

    private LcDtos() {
    }

    public record LetterOfCreditWrite(
            @NotBlank @Size(max = 50) String lcNo,
            @NotNull UUID contractId,
            UUID orderId,
            @NotBlank @Size(max = 200) String issuingBank,
            @Size(max = 200) String advisingBank,
            @NotNull @Pattern(regexp = "^-?\\d{1,15}(\\.\\d{1,4})?$") String amount,
            @Pattern(regexp = "^\\d{1,2}(\\.\\d{1,2})?$") String tolerancePercent,
            @NotNull LocalDate issueDate,
            @NotNull LocalDate expiryDate,
            @NotNull LocalDate latestShipmentDate,
            /** Vắng thì là 21 ngày. */
            @Min(1) @Max(90) Integer presentationDays,
            LocalDate shippedDate,
            @Size(max = 1000) String note) {
    }

    public record LcStatusChange(@NotNull LcStatus toStatus, @Size(max = 1000) String note) {
    }

    public record LcHistoryEntry(LcStatus fromStatus, LcStatus toStatus, UUID actorId, String note, Instant at) {
    }

    public record LetterOfCreditView(
            UUID id,
            String lcNo,
            UUID contractId,
            String contractNo,
            UUID orderId,
            UUID partnerId,
            UUID branchId,
            Direction direction,
            String issuingBank,
            String advisingBank,
            String currency,
            String amount,
            String tolerancePercent,
            LocalDate issueDate,
            LocalDate expiryDate,
            LocalDate latestShipmentDate,
            int presentationDays,
            LocalDate shippedDate,
            LocalDate presentationDeadline,
            LcStatus status,
            LcDeadlineType nextDeadlineType,
            LocalDate nextDeadline,
            /** Âm khi đã quá hạn; null khi không còn hạn nào phải theo dõi. */
            Long daysLeft,
            String note,
            long version,
            /** Chỉ có ở API chi tiết; nơi khác vắng hẳn trường này. */
            @JsonInclude(JsonInclude.Include.NON_NULL) List<LcHistoryEntry> history) {
    }
}
