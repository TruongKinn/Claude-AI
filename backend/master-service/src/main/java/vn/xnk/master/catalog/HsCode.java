package vn.xnk.master.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import vn.xnk.master.common.BaseEntity;

/** Mã HS (data-model.md, hs_code): phân loại hải quan. Dữ liệu tham chiếu, không có API ghi ở giai đoạn này. */
@Entity
@Table(name = "hs_code")
public class HsCode extends BaseEntity {

    @Column(name = "code", nullable = false, unique = true, length = 20)
    private String code;

    @Column(name = "description", nullable = false, length = 500)
    private String description;

    protected HsCode() {
    }

    public HsCode(UUID id, String code, String description) {
        super(id);
        this.code = code;
        this.description = description;
    }

    public String getCode() {
        return code;
    }

    public String getDescription() {
        return description;
    }
}
