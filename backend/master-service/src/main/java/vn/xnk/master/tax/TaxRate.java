package vn.xnk.master.tax;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.TaxRateConverter;
import java.time.LocalDate;
import java.util.UUID;
import vn.xnk.master.common.BaseEntity;

/**
 * Thuế suất của một mã HS và loại thuế trong một khoảng ngày hiệu lực (data-model.md tax_rate; R14).
 * {@code effectiveTo == null} nghĩa là còn hiệu lực. Ràng buộc chồng lấn nằm ở cơ sở dữ liệu (V4__tax_rate.sql).
 */
@Entity
@Table(name = "tax_rate")
public class TaxRate extends BaseEntity {

    @Column(name = "hs_code", nullable = false, length = 20)
    private String hsCode;

    @Column(name = "tax_type", nullable = false, length = 20)
    private String taxType;

    @Column(name = "rate", nullable = false)
    @Convert(converter = TaxRateConverter.class)
    private BigDecimal rate;

    @Column(name = "effective_from", nullable = false)
    private LocalDate effectiveFrom;

    @Column(name = "effective_to")
    private LocalDate effectiveTo;

    protected TaxRate() {
    }

    public TaxRate(UUID id, String hsCode, String taxType, BigDecimal rate, LocalDate effectiveFrom,
            LocalDate effectiveTo) {
        super(id);
        this.hsCode = hsCode;
        this.taxType = taxType;
        this.rate = rate;
        this.effectiveFrom = effectiveFrom;
        this.effectiveTo = effectiveTo;
    }

    public String getHsCode() {
        return hsCode;
    }

    public String getTaxType() {
        return taxType;
    }

    public BigDecimal getRate() {
        return rate;
    }

    public LocalDate getEffectiveFrom() {
        return effectiveFrom;
    }

    public LocalDate getEffectiveTo() {
        return effectiveTo;
    }
}
