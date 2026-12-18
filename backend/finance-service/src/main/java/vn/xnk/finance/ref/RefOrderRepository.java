package vn.xnk.finance.ref;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

public interface RefOrderRepository extends JpaRepository<RefOrder, UUID>, ScopedRepository<RefOrder, UUID> {

    Optional<RefOrder> findFirstByNo(String no);
}
