package vn.xnk.finance.tax;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Hình dạng JSON của thuế (finance-service.yaml, TaxCalculation và previewTax). Số tiền là chuỗi thập phân. */
public final class TaxDtos {

    private TaxDtos() {
    }

    public record PreviewLine(@NotBlank String hsCode, @NotNull String amount) {
    }

    public record PreviewRequest(
            @NotNull LocalDate calcDate,
            @NotNull @Pattern(regexp = "[A-Z]{3}") String currency,
            @NotNull @Size(min = 1) List<@Valid PreviewLine> lines) {
    }

    public record TaxCalculationView(UUID orderLineId, String hsCode, String taxType, UUID taxRateId, String rate,
            String basisAmount, String taxAmount, String currency, UUID rateId, String baseTaxAmount,
            LocalDate calcDate, String stage) {
    }
}
