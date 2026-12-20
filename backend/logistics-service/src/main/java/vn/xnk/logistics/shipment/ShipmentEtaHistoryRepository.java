package vn.xnk.logistics.shipment;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShipmentEtaHistoryRepository extends JpaRepository<ShipmentEtaHistory, UUID> {
}
