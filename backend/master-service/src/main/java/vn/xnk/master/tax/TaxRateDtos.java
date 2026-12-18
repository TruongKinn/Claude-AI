package vn.xnk.master.tax;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;

/** Hình dạng JSON của biểu thuế (master-service.yaml, TaxRate). Thuế suất là chuỗi thập phân từ 0 đến 1. */
public final class TaxRateDtos {

    private TaxRateDtos() {
    }

    public record TaxRateWrite(
            @NotBlank @Size(max = 20) String hsCode,
            @NotNull @Pattern(regexp = "IMPORT_DUTY|VAT") String taxType,
            @NotNull @Pattern(regexp = "^(0|0\\.\\d{1,6}|1(\\.0{1,6})?)$") String rate,
            @NotNull LocalDate effectiveFrom,
            LocalDate effectiveTo) {
    }

    public record TaxRateView(UUID id, String hsCode, String taxType, String rate, LocalDate effectiveFrom,
            LocalDate effectiveTo, long version) {
    }
}
