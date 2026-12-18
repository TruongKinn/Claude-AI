package vn.xnk.master.identity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import vn.xnk.master.common.BaseEntity;

/** Quyền (permissions.md mục 1). Dữ liệu tham chiếu, nạp bởi db/seed/V100. */
@Entity
@Table(name = "permission")
public class Permission extends BaseEntity {

    @Column(name = "code", nullable = false, unique = true, length = 100)
    private String code;

    @Column(name = "description", nullable = false, length = 500)
    private String description;

    @Column(name = "implicit", nullable = false)
    private boolean implicit;

    protected Permission() {
    }

    public String getCode() {
        return code;
    }

    public String getDescription() {
        return description;
    }

    public boolean isImplicit() {
        return implicit;
    }
}
