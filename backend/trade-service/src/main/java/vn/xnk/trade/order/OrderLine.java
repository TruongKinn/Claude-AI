package vn.xnk.trade.order;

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
import vn.xnk.trade.common.BaseEntity;

/**
 * Dòng hàng của đơn. {@code hsCode}, {@code productSku}, {@code unit} là bản chụp lúc tạo đơn (data-model.md mục 2),
 * nên đổi danh mục sau đó không làm đổi đơn đã lập.
 */
@Entity
@Table(name = "order_line")
public class OrderLine extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private TradeOrder tradeOrder;

    @Column(name = "line_no", nullable = false)
    private int lineNo;

    @Column(name = "product_id", nullable = false)
    private UUID productId;

    @Column(name = "product_sku", nullable = false, length = 50)
    private String productSku;

    @Column(name = "hs_code", nullable = false, length = 20)
    private String hsCode;

    @Column(name = "unit", length = 20)
    private String unit;

    @Column(name = "quantity", nullable = false, precision = 19, scale = 4)
    private BigDecimal quantity;

    @Column(name = "unit_price", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal unitPrice;

    @Column(name = "line_total", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal lineTotal;

    protected OrderLine() {
    }

    public OrderLine(UUID id, TradeOrder order, int lineNo, UUID productId, String productSku, String hsCode,
            String unit, BigDecimal quantity, BigDecimal unitPrice, BigDecimal lineTotal) {
        super(id);
        this.tradeOrder = order;
        this.lineNo = lineNo;
        this.productId = productId;
        this.productSku = productSku;
        this.hsCode = hsCode;
        this.unit = unit;
        this.quantity = quantity;
        this.unitPrice = unitPrice;
        this.lineTotal = lineTotal;
    }

    public int getLineNo() {
        return lineNo;
    }

    public UUID getProductId() {
        return productId;
    }

    public String getProductSku() {
        return productSku;
    }

    public String getHsCode() {
        return hsCode;
    }

    public String getUnit() {
        return unit;
    }

    public BigDecimal getQuantity() {
        return quantity;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public BigDecimal getLineTotal() {
        return lineTotal;
    }
}
