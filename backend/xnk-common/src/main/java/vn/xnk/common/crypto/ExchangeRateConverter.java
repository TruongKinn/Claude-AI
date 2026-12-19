package vn.xnk.common.crypto;

import jakarta.persistence.Converter;

/** Tỷ giá quy đổi về đồng tiền gốc: numeric(19,8) cũ, nay mã hóa. */
@Converter(autoApply = false)
public class ExchangeRateConverter extends EncryptedDecimalConverter {

    public ExchangeRateConverter() {
        super(8);
    }
}
