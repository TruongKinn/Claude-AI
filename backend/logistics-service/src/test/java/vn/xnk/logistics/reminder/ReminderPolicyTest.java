package vn.xnk.logistics.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.xnk.logistics.document.DocumentStatus;
import vn.xnk.logistics.document.DocumentType;
import vn.xnk.logistics.document.ShipmentDocumentChecklist;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.DocInput;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.Result;
import vn.xnk.logistics.shipment.ShipmentMode;
import vn.xnk.logistics.shipment.ShipmentStatus;

class ReminderPolicyTest {

    /** ETA ngày 25/12/2026 00:00 giờ Việt Nam (UTC+7). */
    private static final Instant ETA_25_DEC = Instant.parse("2026-12-24T17:00:00Z");

    private static final List<DocInput> NONE = List.of();

    private static Result missingSea(ShipmentStatus status, List<DocInput> docs) {
        return ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, status, docs);
    }

    @Test
    void nullEtaDecidesNothing() {
        Result r = missingSea(ShipmentStatus.BOOKED, NONE);
        assertThat(ReminderPolicy.decide(LocalDate.of(2026, 12, 20), null, ShipmentStatus.BOOKED, r)).isEmpty();
    }

    @Test
    void sixDaysBeforeEtaIsNotYetReminded() {
        Result r = missingSea(ShipmentStatus.BOOKED, NONE);
        assertThat(ReminderPolicy.decide(LocalDate.of(2026, 12, 19), ETA_25_DEC, ShipmentStatus.BOOKED, r)).isEmpty();
    }

    @Test
    void fiveDaysBeforeEtaRemindsMissingCustomsDeclaration() {
        List<DocInput> docs = List.of(
                new DocInput(DocumentType.COMMERCIAL_INVOICE, DocumentStatus.APPROVED, "CI1"),
                new DocInput(DocumentType.PACKING_LIST, DocumentStatus.APPROVED, "PL1"),
                new DocInput(DocumentType.BILL_OF_LADING, DocumentStatus.APPROVED, "BL1"));
        Result r = ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, ShipmentStatus.IN_TRANSIT, docs, true);
        List<ReminderPolicy.Reminder> out = ReminderPolicy.decide(LocalDate.of(2026, 12, 20), ETA_25_DEC,
                ShipmentStatus.IN_TRANSIT, r);
        assertThat(out).containsExactly(new ReminderPolicy.Reminder(ReminderPolicy.ReminderKind.DOCUMENT_MISSING,
                DocumentType.CUSTOMS_DECLARATION, null));
    }

    @Test
    void afterEtaWithBlockersRemindsOverdueOnce() {
        Result r = missingSea(ShipmentStatus.ARRIVED, NONE);
        List<ReminderPolicy.Reminder> out = ReminderPolicy.decide(LocalDate.of(2026, 12, 26), ETA_25_DEC,
                ShipmentStatus.ARRIVED, r);
        assertThat(out).containsExactly(new ReminderPolicy.Reminder(ReminderPolicy.ReminderKind.OVERDUE_DOCUMENTS,
                null, null));
    }

    @Test
    void noRemindersWhenNothingBlocks() {
        List<DocInput> docs = List.of(
                new DocInput(DocumentType.COMMERCIAL_INVOICE, DocumentStatus.APPROVED, "CI1"),
                new DocInput(DocumentType.PACKING_LIST, DocumentStatus.APPROVED, "PL1"),
                new DocInput(DocumentType.BILL_OF_LADING, DocumentStatus.APPROVED, "BL1"));
        Result r = missingSea(ShipmentStatus.BOOKED, docs);
        assertThat(ReminderPolicy.decide(LocalDate.of(2026, 12, 21), ETA_25_DEC, ShipmentStatus.BOOKED, r)).isEmpty();
    }
}
