package vn.xnk.finance.rate;

import java.time.LocalDate;

/** Không có tỷ giá nào (kể cả mang sang) cho đồng tiền vào ngày đó. Ném để sự kiện được thử lại, không bỏ qua. */
public class ExchangeRateMissingException extends RuntimeException {

    public ExchangeRateMissingException(String currency, LocalDate date) {
        super("Chưa có tỷ giá " + currency + " đến ngày " + date);
    }
}
