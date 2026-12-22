package vn.xnk.master.branch;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.xnk.master.common.ActiveStatus;
import vn.xnk.master.common.BaseEntity;

/**
 * Chi nhánh (data-model.md, branch): đơn vị tổ chức và sở hữu kho. {@code branchId} là ánh xạ chỉ đọc của cột
 * {@code id} để {@code ScopeSpecifications} lọc danh sách chi nhánh theo phạm vi của người dùng.
 */
@Entity
@Table(name = "branch")
public class Branch extends BaseEntity {

    @Column(name = "code", nullable = false, unique = true, length = 20)
    private String code;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "timezone", nullable = false, length = 50)
    private String timezone;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 10)
    private ActiveStatus status;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "country_code", nullable = false, length = 2)
    private String countryCode = "VN";

    @Column(name = "id", insertable = false, updatable = false)
    private UUID branchId;

    protected Branch() {
    }

    public Branch(UUID id, String code, String name, String timezone, ActiveStatus status) {
        super(id);
        this.code = code;
        this.name = name;
        this.timezone = timezone;
        this.status = status;
    }

    public void update(String name, String timezone, ActiveStatus status) {
        this.name = name;
        this.timezone = timezone;
        this.status = status;
    }

    public void changeCountry(String countryCode) {
        this.countryCode = countryCode;
    }

    public String getCountryCode() {
        return countryCode;
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public String getTimezone() {
        return timezone;
    }

    public ActiveStatus getStatus() {
        return status;
    }

    public UUID getBranchId() {
        return branchId;
    }
}
