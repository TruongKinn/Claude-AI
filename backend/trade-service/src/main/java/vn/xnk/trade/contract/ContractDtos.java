package vn.xnk.trade.contract;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;
import vn.xnk.trade.common.Direction;

/** DTO của hợp đồng theo contracts/openapi/trade-service.yaml. Tiền là chuỗi thập phân (api-conventions mục 8). */
public final class ContractDtos {

    private ContractDtos() {
    }

    public record ContractWrite(
            @NotNull UUID partnerId,
            @NotNull UUID branchId,
            @NotNull Direction direction,
            @NotNull Incoterm incoterm,
            @Size(max = 200) String incotermPlace,
            @NotNull @Pattern(regexp = "^[A-Z]{3}$") String currency,
            @NotNull @Pattern(regexp = "^-?\\d{1,15}(\\.\\d{1,4})?$") String totalValue,
            @NotNull LocalDate signedDate,
            LocalDate validFrom,
            LocalDate validTo) {
    }

    public record ContractView(
            UUID id,
            String no,
            UUID partnerId,
            UUID branchId,
            Direction direction,
            Incoterm incoterm,
            String incotermPlace,
            String currency,
            String totalValue,
            LocalDate signedDate,
            LocalDate validFrom,
            LocalDate validTo,
            ContractStatus status,
            boolean requiresDirectorApproval,
            UUID submittedBy,
            UUID approvedBy,
            String rejectReason,
            long version) {
    }

    public record RejectRequest(@NotBlank @Size(max = 1000) String reason) {
    }
}
