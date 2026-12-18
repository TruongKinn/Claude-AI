package vn.xnk.logistics.shipment;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Lô hàng đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404. */
public interface ShipmentRepository extends JpaRepository<Shipment, UUID>, ScopedRepository<Shipment, UUID> {
}
