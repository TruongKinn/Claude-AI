package vn.xnk.finance.tax;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Một dòng thuế của một dòng hàng: ESTIMATE khi duyệt đơn, FINAL khi chốt (data-model.md tax_calculation). */
@Entity
@Table(name = "tax_calculation")
public class TaxCalculation {

    public static final String ESTIMATE = "ESTIMATE";
    public static final String FINAL = "FINAL";

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "order_id", nullable = false)
    private UUID orderId;

    @Column(name = "order_line_id", nullable = false)
    private UUID orderLineId;

    @Column(name = "hs_code", nullable = false, length = 20)
    private String hsCode;

    @Column(name = "tax_type", nullable = false, length = 20)
    private String taxType;

    @Column(name = "tax_rate_id", nullable = false)
    private UUID taxRateId;

    @Column(name = "basis_amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal basisAmount;

    @Column(name = "tax_amount", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal taxAmount;

    @Column(name = "calc_date", nullable = false)
    private LocalDate calcDate;

    @Column(name = "stage", nullable = false, length = 8)
    private String stage;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "rate_id")
    private UUID rateId;

    @Column(name = "base_tax_amount")
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal baseTaxAmount;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Column(name = "partner_id", nullable = false)
    private UUID partnerId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected TaxCalculation() {
    }

    public TaxCalculation(UUID id, UUID orderId, UUID orderLineId, String hsCode, TaxEngine.TaxLine line,
            LocalDate calcDate, String stage, String currency, UUID rateId, BigDecimal baseTaxAmount, UUID branchId,
            UUID partnerId) {
        this.id = id;
        this.orderId = orderId;
        this.orderLineId = orderLineId;
        this.hsCode = hsCode;
        this.taxType = line.taxType();
        this.taxRateId = line.taxRateId();
        this.basisAmount = line.basisAmount();
        this.taxAmount = line.taxAmount();
        this.calcDate = calcDate;
        this.stage = stage;
        this.currency = currency;
        this.rateId = rateId;
        this.baseTaxAmount = baseTaxAmount;
        this.branchId = branchId;
        this.partnerId = partnerId;
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getOrderId() {
        return orderId;
    }

    public UUID getOrderLineId() {
        return orderLineId;
    }

    public String getHsCode() {
        return hsCode;
    }

    public String getTaxType() {
        return taxType;
    }

    public UUID getTaxRateId() {
        return taxRateId;
    }

    public BigDecimal getBasisAmount() {
        return basisAmount;
    }

    public BigDecimal getTaxAmount() {
        return taxAmount;
    }

    public LocalDate getCalcDate() {
        return calcDate;
    }

    public String getStage() {
        return stage;
    }

    public String getCurrency() {
        return currency;
    }

    public UUID getRateId() {
        return rateId;
    }

    public BigDecimal getBaseTaxAmount() {
        return baseTaxAmount;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public UUID getPartnerId() {
        return partnerId;
    }
}
