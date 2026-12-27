package vn.xnk.logistics.demurrage;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.jobs.JobOutcome;
import vn.xnk.common.util.Ids;
import vn.xnk.logistics.common.LogisticsEventPublisher;
import vn.xnk.logistics.demurrage.StorageChargeService.OpenCharge;
import vn.xnk.logistics.shipment.Shipment;

/**
 * Nhắc phí lưu container: {@code shipment.free_time_expiring} khi còn 3 đến 0 ngày miễn phí, và
 * {@code shipment.free_time_exceeded} mỗi ngày khi đã quá. Mỗi container, mỗi loại phí tối đa một nhắc mỗi ngày
 * (chạy lại an toàn). Lô đã hủy bị bỏ qua. Lô đã giao hoặc đã đóng chỉ còn được nhắc trả vỏ (detention): hàng đã rời
 * cảng nên demurrage không còn chạy (quy tắc nằm ở {@link StorageChargeService}). Chạy không có ngữ cảnh người dùng nên không áp phạm vi.
 */
@Component
public class ContainerFreeTimeReminderJob {

    public static final String JOB = "container-free-time-reminder";
    public static final String LOCK = "logistics-container-free-time-reminder";

    static final String EVENT_EXPIRING = "shipment.free_time_expiring";
    static final String EVENT_EXCEEDED = "shipment.free_time_exceeded";

    private record Key(UUID shipmentId, String containerNo, StorageKind kind) {
    }

    private final StorageChargeService charges;
    private final ContainerFreeTimeReminderLogRepository log;
    private final LogisticsEventPublisher events;

    public ContainerFreeTimeReminderJob(StorageChargeService charges, ContainerFreeTimeReminderLogRepository log,
            LogisticsEventPublisher events) {
        this.charges = charges;
        this.log = log;
        this.events = events;
    }

    @Transactional
    public JobOutcome run(LocalDate today) {
        Set<Key> reminded = log.findByRemindOn(today).stream()
                .map(l -> new Key(l.getShipmentId(), l.getContainerNo(), l.getKind()))
                .collect(Collectors.toCollection(HashSet::new));
        int sent = 0;
        for (OpenCharge charge : charges.openCharges((root, query, cb) -> cb.conjunction(), today)) {
            Key key = new Key(charge.shipment().getId(), charge.container().getContainerNo(), charge.kind());
            if (needsReminder(charge) && reminded.add(key)) {
                send(today, charge);
                sent++;
            }
        }
        return JobOutcome.completed(sent, null, null);
    }

    private static boolean needsReminder(OpenCharge charge) {
        StorageState state = charge.result().state();
        return state == StorageState.EXPIRING || state == StorageState.EXCEEDED;
    }

    private void send(LocalDate today, OpenCharge charge) {
        Shipment shipment = charge.shipment();
        String containerNo = charge.container().getContainerNo();
        boolean exceeded = charge.result().state() == StorageState.EXCEEDED;
        String eventType = exceeded ? EVENT_EXCEEDED : EVENT_EXPIRING;
        events.publish(eventType, "Shipment", shipment.getId(), EventEnvelope.Actor.system(JOB), Map.of(
                "shipmentId", shipment.getId().toString(),
                "no", shipment.getNo(),
                "partnerId", shipment.getPartnerId().toString(),
                "branchId", shipment.getBranchId().toString(),
                "containerNo", containerNo,
                "kind", charge.kind().name(),
                "lastFreeDate", charge.result().lastFreeDate().toString(),
                "days", Math.abs(charge.result().daysLeft())));
        log.save(new ContainerFreeTimeReminderLog(Ids.newUuidV7(), shipment.getId(), containerNo, charge.kind(),
                today, eventType, Instant.now()));
    }
}
