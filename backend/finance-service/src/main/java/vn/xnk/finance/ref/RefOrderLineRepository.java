package vn.xnk.finance.ref;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefOrderLineRepository extends JpaRepository<RefOrderLine, UUID> {

    List<RefOrderLine> findAllByOrderIdInOrderByOrderIdAscLineNoAsc(Collection<UUID> orderIds);

    boolean existsByOrderId(UUID orderId);
}
