package vn.xnk.finance.tax;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.stereotype.Component;
import vn.xnk.common.util.CurrencyScale;

/**
 * Công thức thuế duy nhất của hệ thống (data-model.md mục 4, giả định chuẩn). Thuế nhập khẩu trên giá trị hàng; VAT
 * trên giá trị hàng cộng thuế nhập khẩu. Mỗi khoản làm tròn HALF_UP theo số lẻ của đồng tiền. Đổi công thức chỉ sửa ở đây.
 */
@Component
public class TaxEngine {

    public static final String IMPORT_DUTY = "IMPORT_DUTY";
    public static final String VAT = "VAT";

    public record TaxLine(UUID taxRateId, String taxType, BigDecimal rate, BigDecimal basisAmount,
            BigDecimal taxAmount) {
    }

    public record TaxResult(TaxLine importDuty, TaxLine vat) {
    }

    public TaxResult calculate(String currency, BigDecimal lineValue, String hsCode, LocalDate date,
            TaxRateLookup lookup) {
        int scale = CurrencyScale.scaleOf(currency);
        TaxRateRow duty = lookup.find(hsCode, IMPORT_DUTY, date)
                .orElseThrow(() -> new TaxRateMissingException(hsCode, IMPORT_DUTY, date));
        TaxRateRow vat = lookup.find(hsCode, VAT, date)
                .orElseThrow(() -> new TaxRateMissingException(hsCode, VAT, date));

        BigDecimal dutyAmount = lineValue.multiply(duty.rate()).setScale(scale, RoundingMode.HALF_UP);
        BigDecimal vatBasis = lineValue.add(dutyAmount);
        BigDecimal vatAmount = vatBasis.multiply(vat.rate()).setScale(scale, RoundingMode.HALF_UP);

        return new TaxResult(
                new TaxLine(duty.id(), IMPORT_DUTY, duty.rate(), lineValue, dutyAmount),
                new TaxLine(vat.id(), VAT, vat.rate(), vatBasis, vatAmount));
    }
}
