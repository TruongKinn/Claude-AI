package vn.xnk.common.crypto;

import jakarta.persistence.Converter;

/** Thuế suất (IMPORT_DUTY, VAT): numeric(9,6) cũ, nay mã hóa. */
@Converter(autoApply = false)
public class TaxRateConverter extends EncryptedDecimalConverter {

    public TaxRateConverter() {
        super(6);
    }
}
