package vn.xnk.master.threshold;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;

/** Hình dạng JSON của ngưỡng (master-service.yaml, ApprovalThreshold). Số tiền là chuỗi thập phân (Money). */
public final class ThresholdDtos {

    private ThresholdDtos() {
    }

    public record ThresholdWrite(
            @NotNull @Pattern(regexp = "[A-Z]{3}") String currency,
            @NotNull @Pattern(regexp = "\\d{1,15}(\\.\\d{1,4})?") String amount,
            @NotNull LocalDate effectiveFrom) {
    }

    public record ThresholdView(String currency, String amount, LocalDate effectiveFrom) {
    }
}
