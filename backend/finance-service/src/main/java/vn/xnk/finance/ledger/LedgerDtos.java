package vn.xnk.finance.ledger;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Hình dạng JSON của công nợ và thanh toán (finance-service.yaml). Số tiền là chuỗi thập phân. */
public final class LedgerDtos {

    private LedgerDtos() {
    }

    public record AllocationWrite(@NotNull UUID accountItemId, @NotNull BigDecimal amount) {
    }

    public record PaymentWrite(
            @NotNull @Pattern(regexp = "IN|OUT") String direction,
            @NotNull UUID partnerId,
            @NotNull UUID branchId,
            @NotNull @Pattern(regexp = "[A-Z]{3}") String currency,
            @NotNull BigDecimal amount,
            @NotNull Instant paidAt,
            @Valid @Size(min = 1) List<@Valid AllocationWrite> allocations) {
    }

    public record AccountItemView(UUID id, String kind, UUID partnerId, UUID branchId, UUID orderId, String currency,
            String originalAmount, String outstandingAmount, String baseAmount, LocalDate txnDate, LocalDate dueDate,
            int installmentNo, int installmentCount, DueTrigger dueTrigger, Integer dueDays, String status,
            UUID rateId) {

        public static AccountItemView of(AccountItem i) {
            return new AccountItemView(i.getId(), i.getKind(), i.getPartnerId(), i.getBranchId(), i.getOrderId(),
                    i.getCurrency(), i.getOriginalAmount().toPlainString(), i.getOutstandingAmount().toPlainString(),
                    i.getBaseAmount() == null ? null : i.getBaseAmount().toPlainString(), i.getTxnDate(), i.getDueDate(),
                    i.getInstallmentNo(), i.getInstallmentCount(), i.getDueTrigger(), i.getDueDays(), i.getStatus(),
                    i.getRateId());
        }
    }

    public record DueDateWrite(@NotNull LocalDate dueDate, @NotBlank @Size(max = 500) String reason) {
    }

    /** Tuổi nợ của một đối tác, một đồng tiền, một loại. Số ngày quá hạn tính tới {@link AccountAging#asOf()}. */
    public record AgingRow(UUID partnerId, String currency, String kind, String notDue, String days1To30,
            String days31To60, String days61To90, String daysOver90, String noDueDate, String total) {
    }

    public record AccountAging(LocalDate asOf, List<AgingRow> rows) {
    }

    public record PaymentView(UUID id, String direction, UUID partnerId, UUID branchId, String currency, String amount,
            Instant paidAt, String method, List<AllocationView> allocations) {
    }

    public record AllocationView(UUID accountItemId, String amount, UUID rateId, String baseAmount) {
    }
}
