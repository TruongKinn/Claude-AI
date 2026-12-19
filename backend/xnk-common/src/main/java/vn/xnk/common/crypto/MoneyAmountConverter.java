package vn.xnk.common.crypto;

import jakarta.persistence.Converter;

/** Số tiền, số dư, ngưỡng: numeric(19,4) cũ, nay mã hóa. */
@Converter(autoApply = false)
public class MoneyAmountConverter extends EncryptedDecimalConverter {

    public MoneyAmountConverter() {
        super(4);
    }
}
