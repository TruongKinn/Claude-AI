package vn.xnk.logistics.shipment;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ContainerRepository extends JpaRepository<Container, UUID> {

    List<Container> findByShipmentIdOrderByContainerNoAsc(UUID shipmentId);

    @Modifying
    @Query("delete from Container c where c.shipmentId = :shipmentId")
    void deleteByShipmentId(@Param("shipmentId") UUID shipmentId);
}
