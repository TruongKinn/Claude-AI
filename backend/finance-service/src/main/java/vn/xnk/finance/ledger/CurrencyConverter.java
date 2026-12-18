package vn.xnk.finance.ledger;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;
import vn.xnk.common.util.CurrencyScale;
import vn.xnk.common.util.Money;
import vn.xnk.finance.rate.ExchangeRate;

/**
 * Quy đổi khi ghi sổ (R12, FR-018). Chỉ làm tròn một lần ở cuối, theo số lẻ của đồng tiền gốc VND. Kết quả kèm
 * {@code rateId} để tái tính (SC-006).
 */
public final class CurrencyConverter {

    private CurrencyConverter() {
    }

    public record Conversion(BigDecimal baseAmount, UUID rateId) {
    }

    public static Conversion convert(Money amount, ExchangeRate rate) {
        if (!amount.currency().equals(rate.getCurrency())) {
            throw new IllegalArgumentException("Tỷ giá " + rate.getCurrency() + " không áp dụng cho " + amount.currency());
        }
        BigDecimal base = amount.amount()
                .multiply(rate.getRateToBase())
                .setScale(CurrencyScale.scaleOf(rate.getBaseCurrency()), RoundingMode.HALF_UP);
        return new Conversion(base, rate.getId());
    }
}
