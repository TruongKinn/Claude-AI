package vn.xnk.common.crypto;

import jakarta.persistence.AttributeConverter;
import java.math.BigDecimal;

/**
 * Converter JPA: số thập phân lưu dưới dạng chuỗi đã mã hóa. Thuộc tính Java vẫn là {@link BigDecimal}; cột DB là
 * varchar. Số lẻ được làm tròn về {@link #scale()} khi ghi, đúng như numeric(p, s) trước đây.
 *
 * <p>Không dùng {@code autoApply}: chỉ các trường tiền được khai báo tường minh bằng {@code @Convert}.
 */
public abstract class EncryptedDecimalConverter implements AttributeConverter<BigDecimal, String> {

    private final int scale;

    protected EncryptedDecimalConverter(int scale) {
        this.scale = scale;
    }

    /** Số lẻ của cột gốc; backfill dùng cùng giá trị này. */
    public int scale() {
        return scale;
    }

    @Override
    public String convertToDatabaseColumn(BigDecimal attribute) {
        return CryptoRuntime.cipher().encryptDecimal(attribute, scale);
    }

    @Override
    public BigDecimal convertToEntityAttribute(String dbData) {
        return CryptoRuntime.cipher().decryptDecimal(dbData);
    }
}
