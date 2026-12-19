package vn.xnk.finance.rate;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.ExchangeRateConverter;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.finance.common.AuditableEntity;

/**
 * Tỷ giá một đơn vị ngoại tệ ra đồng tiền gốc (VND) vào một ngày (data-model.md exchange_rate; R12, R13).
 * {@code carriedOver} đánh dấu tỷ giá mang sang từ ngày trước khi nguồn lỗi; {@code manual} đánh dấu nhập tay.
 */
@Entity
@Table(name = "exchange_rate")
public class ExchangeRate extends AuditableEntity {

    static final String BASE = "VND";

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "rate_date", nullable = false)
    private LocalDate rateDate;

    @Column(name = "rate_to_base", nullable = false)
    @Convert(converter = ExchangeRateConverter.class)
    private BigDecimal rateToBase;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "base_currency", nullable = false, length = 3)
    private String baseCurrency;

    @Column(name = "source", nullable = false, length = 40)
    private String source;

    @Column(name = "is_carried_over", nullable = false)
    private boolean carriedOver;

    @Column(name = "is_manual", nullable = false)
    private boolean manual;

    @Column(name = "fetched_at", nullable = false)
    private Instant fetchedAt;

    protected ExchangeRate() {
    }

    public ExchangeRate(UUID id, UUID actorId, String currency, LocalDate rateDate, BigDecimal rateToBase,
            String source, boolean carriedOver, boolean manual, Instant fetchedAt) {
        super(id, actorId);
        this.currency = currency;
        this.rateDate = rateDate;
        this.rateToBase = rateToBase;
        this.baseCurrency = BASE;
        this.source = source;
        this.carriedOver = carriedOver;
        this.manual = manual;
        this.fetchedAt = fetchedAt;
    }

    /** Ghi đè giá trị của một dòng đã có cùng (đồng tiền, ngày, nguồn). */
    public void update(BigDecimal newRate, boolean newCarriedOver, boolean newManual, Instant newFetchedAt,
            UUID actorId) {
        this.rateToBase = newRate;
        this.carriedOver = newCarriedOver;
        this.manual = newManual;
        this.fetchedAt = newFetchedAt;
        touch(actorId);
    }

    public String getCurrency() {
        return currency;
    }

    public LocalDate getRateDate() {
        return rateDate;
    }

    public BigDecimal getRateToBase() {
        return rateToBase;
    }

    public String getBaseCurrency() {
        return baseCurrency;
    }

    public String getSource() {
        return source;
    }

    public boolean isCarriedOver() {
        return carriedOver;
    }

    public boolean isManual() {
        return manual;
    }

    public Instant getFetchedAt() {
        return fetchedAt;
    }
}
