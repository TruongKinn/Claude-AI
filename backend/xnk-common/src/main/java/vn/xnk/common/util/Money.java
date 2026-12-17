package vn.xnk.common.util;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

/**
 * Số tiền luôn đi cùng đồng tiền. Không làm tròn ở bước trung gian; chỉ {@link #rounded()}
 * làm tròn HALF_UP theo số lẻ của đồng tiền (R12, FR-018).
 */
public record Money(BigDecimal amount, String currency) {

    public Money {
        Objects.requireNonNull(amount, "amount");
        Objects.requireNonNull(currency, "currency");
        CurrencyScale.scaleOf(currency); // ném lỗi nếu đồng tiền không hợp lệ
    }

    public static Money of(String amount, String currency) {
        return new Money(new BigDecimal(amount), currency);
    }

    public static Money of(BigDecimal amount, String currency) {
        return new Money(amount, currency);
    }

    /** Thành tiền của dòng đơn: số lượng x đơn giá, làm tròn một lần ở cuối. */
    public static Money lineTotal(BigDecimal quantity, BigDecimal unitPrice, String currency) {
        return new Money(quantity.multiply(unitPrice), currency).rounded();
    }

    public Money add(Money other) {
        requireSameCurrency(other);
        return new Money(amount.add(other.amount), currency);
    }

    public Money subtract(Money other) {
        requireSameCurrency(other);
        return new Money(amount.subtract(other.amount), currency);
    }

    public Money rounded() {
        return new Money(amount.setScale(CurrencyScale.scaleOf(currency), RoundingMode.HALF_UP), currency);
    }

    private void requireSameCurrency(Money other) {
        if (!currency.equals(other.currency)) {
            throw new IllegalArgumentException("Không cộng được hai đồng tiền khác nhau: " + currency + " và " + other.currency);
        }
    }
}
