package vn.xnk.finance.ref;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import vn.xnk.common.crypto.MoneyAmountConverter;

/**
 * Dòng hàng của đơn đã duyệt, lưu từ order.approved để tính giá vốn. Không mang phạm vi riêng: chỉ đọc sau khi đã kiểm phạm vi
 * trên {@link RefOrder}. {@code id} trùng {@code order_line_id} của tax_calculation.
 */
@Entity
@Table(name = "ref_order_line")
public class RefOrderLine {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "order_id", nullable = false)
    private UUID orderId;

    @Column(name = "line_no", nullable = false)
    private int lineNo;

    @Column(name = "product_id", nullable = false)
    private UUID productId;

    @Column(name = "hs_code", length = 20)
    private String hsCode;

    @Column(name = "quantity", nullable = false, precision = 19, scale = 4)
    private BigDecimal quantity;

    @Column(name = "line_total", nullable = false)
    @Convert(converter = MoneyAmountConverter.class)
    private BigDecimal lineTotal;

    protected RefOrderLine() {
    }

    public RefOrderLine(UUID orderId, int lineNo, UUID productId, String hsCode, BigDecimal quantity,
            BigDecimal lineTotal) {
        this.id = stableId(orderId, lineNo);
        this.orderId = orderId;
        this.lineNo = lineNo;
        this.productId = productId;
        this.hsCode = hsCode;
        this.quantity = quantity;
        this.lineTotal = lineTotal;
    }

    /** order.approved không mang id dòng: id ổn định suy từ đơn và vị trí dòng tính từ 0 (xem data-model.md). */
    public static UUID stableId(UUID orderId, int lineNo) {
        return UUID.nameUUIDFromBytes((orderId + "/" + (lineNo - 1)).getBytes(StandardCharsets.UTF_8));
    }

    public UUID getId() {
        return id;
    }

    public UUID getOrderId() {
        return orderId;
    }

    public int getLineNo() {
        return lineNo;
    }

    public UUID getProductId() {
        return productId;
    }

    public String getHsCode() {
        return hsCode;
    }

    public BigDecimal getQuantity() {
        return quantity;
    }

    public BigDecimal getLineTotal() {
        return lineTotal;
    }
}
