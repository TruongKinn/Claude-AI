package vn.xnk.logistics.reminder;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import vn.xnk.logistics.document.DocumentType;
import vn.xnk.logistics.document.ShipmentDocumentChecklist;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.Issue;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.Result;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.Severity;
import vn.xnk.logistics.shipment.ShipmentStatus;

/**
 * Quyết định khi nào nhắc chứng từ thiếu. Thuần logic: ngày hôm nay do người gọi truyền vào.
 * <ul>
 *   <li>ETA trống: không nhắc.</li>
 *   <li>Còn tối đa {@link #REMIND_DAYS} ngày tới ETA và có BLOCKER: mỗi loại một nhắc {@code DOCUMENT_MISSING}.</li>
 *   <li>Quá ETA và còn BLOCKER: một nhắc {@code OVERDUE_DOCUMENTS} gộp các loại.</li>
 * </ul>
 * ETA được đổi về ngày theo múi giờ Việt Nam.
 */
public final class ReminderPolicy {

    public static final int REMIND_DAYS = 5;
    static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private static final Set<ShipmentStatus> CLOSED_STATES = EnumSet.of(
            ShipmentStatus.DELIVERED, ShipmentStatus.CLOSED, ShipmentStatus.CANCELLED);

    public enum ReminderKind { DOCUMENT_MISSING, OVERDUE_DOCUMENTS }

    /** {@code documentType} null với nhắc quá ETA (gộp các loại). */
    public record Reminder(ReminderKind kind, DocumentType documentType, String documentNo) {
    }

    private ReminderPolicy() {
    }

    public static List<Reminder> decide(LocalDate today, Instant eta, ShipmentStatus status, Result result) {
        if (eta == null || CLOSED_STATES.contains(status)) {
            return List.of();
        }
        List<Issue> blockers = result.issues().stream().filter(i -> i.severity() == Severity.BLOCKER).toList();
        if (blockers.isEmpty()) {
            return List.of();
        }
        LocalDate etaDate = eta.atZone(ZONE).toLocalDate();
        if (today.isAfter(etaDate)) {
            return List.of(new Reminder(ReminderKind.OVERDUE_DOCUMENTS, null, null));
        }
        long daysLeft = ChronoUnit.DAYS.between(today, etaDate);
        if (daysLeft > REMIND_DAYS) {
            return List.of();
        }
        List<Reminder> out = new ArrayList<>();
        for (Issue issue : blockers) {
            out.add(new Reminder(ReminderKind.DOCUMENT_MISSING, issue.type(), null));
        }
        return List.copyOf(out);
    }
}
