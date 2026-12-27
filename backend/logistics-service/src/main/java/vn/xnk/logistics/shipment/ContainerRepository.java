package vn.xnk.logistics.shipment;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ContainerRepository extends JpaRepository<Container, UUID> {

    List<Container> findByShipmentIdOrderByContainerNoAsc(UUID shipmentId);

    Optional<Container> findByIdAndShipmentId(UUID id, UUID shipmentId);
}
