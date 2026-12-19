package vn.xnk.master.identity;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import vn.xnk.common.crypto.MoneyAmountConverter;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.master.common.BaseEntity;

/** Ngưỡng giá trị hợp đồng người dùng được lập theo đồng tiền (FR-003). */
@Entity
@Table(name = "user_limit")
public class UserLimit extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private UserAccount user;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Column(name = "max_contract_value", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal maxContractValue;

    protected UserLimit() {
    }

    public UserLimit(UUID id, UserAccount user, String currency, BigDecimal maxContractValue) {
        super(id);
        this.user = user;
        this.currency = currency;
        this.maxContractValue = maxContractValue;
    }

    public String getCurrency() {
        return currency;
    }

    public BigDecimal getMaxContractValue() {
        return maxContractValue;
    }
}
