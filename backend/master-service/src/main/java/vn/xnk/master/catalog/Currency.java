package vn.xnk.master.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Đồng tiền ISO 4217 (data-model.md, currency). Dữ liệu tham chiếu nạp ở V2. {@code currency} là ánh xạ chỉ đọc của
 * {@code code} để {@code ScopeSpecifications} lọc theo phạm vi đồng tiền.
 */
@Entity
@Table(name = "currency")
public class Currency {

    @Id
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "code", length = 3)
    private String id;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "scale", nullable = false)
    private short scale;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "code", insertable = false, updatable = false, length = 3)
    private String currency;

    protected Currency() {
    }

    public String getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public short getScale() {
        return scale;
    }
}
