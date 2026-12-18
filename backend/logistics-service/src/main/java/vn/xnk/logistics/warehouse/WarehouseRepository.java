package vn.xnk.logistics.warehouse;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Kho đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404 (FR-004). */
public interface WarehouseRepository extends JpaRepository<Warehouse, UUID>, ScopedRepository<Warehouse, UUID> {

    boolean existsByBranchIdAndCode(UUID branchId, String code);
}
