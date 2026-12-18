package vn.xnk.finance.tax;

import java.time.LocalDate;

/** Không có biểu thuế hiệu lực cho mã HS và ngày đó. Không dùng thuế suất 0 thay thế (FR-021). */
public class TaxRateMissingException extends RuntimeException {

    public TaxRateMissingException(String hsCode, String taxType, LocalDate date) {
        super("Thiếu biểu thuế " + taxType + " cho mã HS " + hsCode + " ngày " + date);
    }
}
