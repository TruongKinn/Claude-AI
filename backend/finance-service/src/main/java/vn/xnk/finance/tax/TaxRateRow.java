package vn.xnk.finance.tax;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import vn.xnk.common.util.BusinessDates;

/** Một khoảng thuế suất của một mã HS và loại thuế (bản sao của tax_rate ở master). {@code effectiveTo == null} còn hiệu lực. */
public record TaxRateRow(UUID id, String hsCode, String taxType, BigDecimal rate, LocalDate effectiveFrom,
        LocalDate effectiveTo) {

    public boolean covers(LocalDate day) {
        return BusinessDates.isEffective(day, effectiveFrom, effectiveTo);
    }
}
