package vn.xnk.logistics.warehouse;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;
import vn.xnk.logistics.common.AuditableEntity;

/** Kho thuộc đúng một chi nhánh (FR-017). {@code branchId} là cột phạm vi cho {@code ScopeSpecifications}. */
@Entity
@Table(name = "warehouse")
public class Warehouse extends AuditableEntity {

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Column(name = "code", nullable = false, length = 20)
    private String code;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 10)
    private WarehouseStatus status;

    protected Warehouse() {
    }

    public Warehouse(UUID id, UUID branchId, String code, String name, WarehouseStatus status, UUID actorId) {
        super(id, actorId);
        this.branchId = branchId;
        this.code = code;
        this.name = name;
        this.status = status;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public WarehouseStatus getStatus() {
        return status;
    }
}
