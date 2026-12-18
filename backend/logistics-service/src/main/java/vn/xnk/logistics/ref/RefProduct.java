package vn.xnk.logistics.ref;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Bản sao sản phẩm (product.changed). */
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

    @Column(name = "hs_code", length = 20)
    private String hsCode;

    @Column(name = "status", nullable = false, length = 10)
    private String status;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected RefProduct() {
    }

    public RefProduct(UUID id, String sku, String name, String hsCode, String status) {
        this.id = id;
        this.sku = sku;
        this.name = name;
        this.hsCode = hsCode;
        this.status = status;
        this.updatedAt = Instant.now();
    }

    public void apply(String sku, String name, String hsCode, String status) {
        this.sku = sku;
        this.name = name;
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
}
