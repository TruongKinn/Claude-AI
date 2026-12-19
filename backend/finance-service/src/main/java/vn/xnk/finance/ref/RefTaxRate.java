package vn.xnk.finance.ref;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.TaxRateConverter;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import vn.xnk.finance.tax.TaxRateRow;

/** Bản sao biểu thuế (data-model.md ref_tax_rate), cập nhật từ tax_rate.changed; id trùng id biểu thuế gốc. */
@Entity
@Table(name = "ref_tax_rate")
public class RefTaxRate {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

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

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected RefTaxRate() {
    }

    public RefTaxRate(UUID id, String hsCode, String taxType, BigDecimal rate, LocalDate effectiveFrom,
            LocalDate effectiveTo) {
        this.id = id;
        this.hsCode = hsCode;
        this.taxType = taxType;
        this.rate = rate;
        this.effectiveFrom = effectiveFrom;
        this.effectiveTo = effectiveTo;
        this.updatedAt = Instant.now();
    }

    public void apply(String newHsCode, String newTaxType, BigDecimal newRate, LocalDate from, LocalDate to) {
        this.hsCode = newHsCode;
        this.taxType = newTaxType;
        this.rate = newRate;
        this.effectiveFrom = from;
        this.effectiveTo = to;
        this.updatedAt = Instant.now();
    }

    public TaxRateRow toRow() {
        return new TaxRateRow(id, hsCode, taxType, rate, effectiveFrom, effectiveTo);
    }

    public UUID getId() {
        return id;
    }

    public BigDecimal getRate() {
        return rate;
    }
}
