package vn.xnk.logistics.reminder;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShipmentReminderLogRepository extends JpaRepository<ShipmentReminderLog, UUID> {

    boolean existsByShipmentIdAndDocumentTypeAndRemindOnAndKind(UUID shipmentId, String documentType,
            LocalDate remindOn, String kind);
}
