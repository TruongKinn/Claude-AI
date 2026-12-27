package vn.xnk.logistics.demurrage;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ContainerFreeTimeReminderLogRepository extends JpaRepository<ContainerFreeTimeReminderLog, UUID> {

    List<ContainerFreeTimeReminderLog> findByRemindOn(LocalDate remindOn);
}
