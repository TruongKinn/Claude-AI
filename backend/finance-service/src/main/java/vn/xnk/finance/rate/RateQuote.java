package vn.xnk.finance.rate;

import java.math.BigDecimal;

/** Một báo giá: 1 đơn vị {@code currency} bằng {@code rateToBase} VND. */
public record RateQuote(String currency, BigDecimal rateToBase) {
}
