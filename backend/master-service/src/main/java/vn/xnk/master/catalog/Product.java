package vn.xnk.master.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;
import vn.xnk.master.common.ActiveStatus;
import vn.xnk.master.common.BaseEntity;

/** Sản phẩm (data-model.md, product). {@code hsCode} là mã HS của sản phẩm. */
@Entity
@Table(name = "product")
public class Product extends BaseEntity {

    @Column(name = "sku", nullable = false, unique = true, length = 50)
    private String sku;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "unit", nullable = false, length = 20)
    private String unit;

    @Column(name = "hs_code", nullable = false, length = 20)
    private String hsCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 10)
    private ActiveStatus status;

    protected Product() {
    }

    public Product(UUID id, String sku, String name, String unit, String hsCode, ActiveStatus status) {
        super(id);
        this.sku = sku;
        this.name = name;
        this.unit = unit;
        this.hsCode = hsCode;
        this.status = status;
    }

    public void update(String name, String unit, String hsCode, ActiveStatus status) {
        this.name = name;
        this.unit = unit;
        this.hsCode = hsCode;
        this.status = status;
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

    public ActiveStatus getStatus() {
        return status;
    }
}
