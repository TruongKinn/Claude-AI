package vn.xnk.finance.rate;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;
import java.time.LocalDate;

/** Thân yêu cầu nhập tay tỷ giá (finance-service.yaml, ExchangeRateWrite). */
public final class ExchangeRateDtos {

    private ExchangeRateDtos() {
    }

    public record ExchangeRateWrite(
            @NotNull @Pattern(regexp = "[A-Z]{3}") String currency,
            @NotNull LocalDate rateDate,
            @NotNull BigDecimal rateToBase) {
    }
}
