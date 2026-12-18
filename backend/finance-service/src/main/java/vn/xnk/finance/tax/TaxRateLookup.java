package vn.xnk.finance.tax;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/** Tra thuế suất đang hiệu lực của (mã HS, loại thuế) vào một ngày (R14). */
@FunctionalInterface
public interface TaxRateLookup {

    Optional<TaxRateRow> find(String hsCode, String taxType, LocalDate date);

    static TaxRateLookup inMemory(List<TaxRateRow> rows) {
        return (hsCode, taxType, date) -> rows.stream()
                .filter(r -> r.hsCode().equals(hsCode) && r.taxType().equals(taxType) && r.covers(date))
                .findFirst();
    }
}
