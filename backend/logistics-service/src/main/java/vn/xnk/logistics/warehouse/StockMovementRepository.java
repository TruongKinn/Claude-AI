package vn.xnk.logistics.warehouse;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

public interface StockMovementRepository extends JpaRepository<StockMovement, UUID>,
        ScopedRepository<StockMovement, UUID> {
}
