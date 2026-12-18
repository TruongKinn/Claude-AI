package vn.xnk.finance.rate;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Tỷ giá trả ra API (finance-service.yaml, ExchangeRate). {@code isCarriedOver} là true khi tỷ giá trả về không phải của
 * đúng ngày được hỏi (mang sang), hoặc dòng lưu đã được đánh dấu mang sang.
 */
public record ExchangeRateView(UUID id, String currency, String baseCurrency, LocalDate rateDate, String rateToBase,
        String source, boolean isCarriedOver, boolean isManual, Instant fetchedAt) {

    public static ExchangeRateView of(ExchangeRate rate, LocalDate requestedDate) {
        boolean carried = rate.isCarriedOver() || !rate.getRateDate().equals(requestedDate);
        return new ExchangeRateView(rate.getId(), rate.getCurrency(), rate.getBaseCurrency(), rate.getRateDate(),
                rate.getRateToBase().toPlainString(), rate.getSource(), carried, rate.isManual(),
                rate.getFetchedAt());
    }

    public static ExchangeRateView of(ExchangeRate rate) {
        return of(rate, rate.getRateDate());
    }

    /** Tên ngắn cho mã gọi; trùng với thuộc tính isCarriedOver. */
    public boolean carriedOver() {
        return isCarriedOver;
    }

}
