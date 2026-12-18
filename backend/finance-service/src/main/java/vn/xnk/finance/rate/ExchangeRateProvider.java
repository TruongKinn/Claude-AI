package vn.xnk.finance.rate;

import java.time.LocalDate;
import java.util.List;

/**
 * Nguồn tỷ giá cắm được (R13). Nguồn tự động ({@link #automatic()} đúng) được job đồng bộ theo lịch; nguồn nhập tay
 * và CSV chỉ nhận dữ liệu qua API hoặc tải tệp.
 */
public interface ExchangeRateProvider {

    String source();

    default boolean automatic() {
        return false;
    }

    /** Tỷ giá của ngày đó từ nguồn tự động. Lỗi nguồn ném {@link RateSourceException}. */
    default List<RateQuote> fetch(LocalDate date) {
        throw new RateSourceException(source() + " không có nguồn tự động");
    }
}
