package vn.xnk.trade.ref;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Bản sao tối thiểu của sản phẩm, cập nhật qua {@code product.changed} (R15). {@code unit} không có trong sự kiện,
 * nên có thể rỗng.
 */
@Entity
@Table(name = "ref_product")
public class RefProduct {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "sku", nullable = false, length = 50)
    private String sku;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "unit", length = 20)
    private String unit;

    @Column(name = "hs_code", nullable = false, length = 20)
    private String hsCode;

    @Column(name = "status", nullable = false, length = 12)
    private String status;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected RefProduct() {
    }

    public RefProduct(UUID id, String sku, String name, String unit, String hsCode, String status) {
        this.id = id;
        this.sku = sku;
        this.name = name;
        this.unit = unit;
        this.hsCode = hsCode;
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getSku() {
        return sku;
    }

    public String getName() {
        return name;
    }

    public String getUnit() {
        return unit;
    }

    public String getHsCode() {
        return hsCode;
    }

    public String getStatus() {
        return status;
    }
}
