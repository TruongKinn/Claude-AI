package vn.xnk.logistics.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.logistics.support.EventSchemas;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * Job nhắc chứng từ: lô còn 5 ngày tới ETA và thiếu chứng từ bắt buộc thì phát một sự kiện cho mỗi loại thiếu;
 * chạy lại cùng ngày không phát thêm; quá ETA phát một nhắc gộp.
 */
class ShipmentReminderJobIT extends LogisticsIntegrationTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String MISSING = "shipment.document_missing";
    private static final String OVERDUE = "shipment.overdue_documents";

    private static final ObjectMapper JSON = new ObjectMapper();

    @Autowired
    private ShipmentReminderJob job;

    @Test
    void remindsOncePerMissingTypeAndNotTwiceOnTheSameDay() {
        LocalDate today = LocalDate.of(2026, 12, 20);
        UUID shipment = seaShipmentWithEta(today.plusDays(5));

        job.run(today);
        // Lô SEA chưa có chứng từ nào: thiếu hóa đơn, phiếu đóng gói, vận đơn, và tờ khai (nhắc trước thông quan).
        assertThat(countOutbox(MISSING, shipment)).isEqualTo(4);
        assertThat(reminderRows(shipment)).isEqualTo(4);

        job.run(today);
        assertThat(countOutbox(MISSING, shipment)).isEqualTo(4);
    }

    @Test
    void afterEtaSendsOneOverdueReminder() {
        LocalDate today = LocalDate.of(2026, 12, 20);
        UUID shipment = seaShipmentWithEta(today.minusDays(1));

        job.run(today);
        assertThat(countOutbox(OVERDUE, shipment)).isEqualTo(1);
        assertThat(countOutbox(MISSING, shipment)).isZero();
    }

    @Test
    void sixDaysBeforeEtaSendsNothing() {
        LocalDate today = LocalDate.of(2026, 12, 20);
        UUID shipment = seaShipmentWithEta(today.plusDays(6));

        job.run(today);
        assertThat(countOutbox(MISSING, shipment)).isZero();
        assertThat(countOutbox(OVERDUE, shipment)).isZero();
    }

    /** etaDate là ngày ETA theo giờ Việt Nam (00:00 giờ VN là ngày hôm trước theo UTC), không phải ngày chạy job. */
    @Test
    void theEventCarriesTheEtaBusinessDateNotTheRunDate() throws Exception {
        LocalDate today = LocalDate.of(2026, 12, 20);
        UUID upcoming = seaShipmentWithEta(today.plusDays(5));
        UUID late = seaShipmentWithEta(today.minusDays(2));

        job.run(today);

        assertEtaDate(MISSING, upcoming, today.plusDays(5));
        assertEtaDate(OVERDUE, late, today.minusDays(2));
    }

    @Test
    void aShipmentWithoutEtaIsNeverReminded() {
        LocalDate today = LocalDate.of(2026, 12, 20);
        UUID shipment = seaShipmentWithEta(today);
        jdbc.update("UPDATE shipment SET eta = NULL WHERE id = ?", shipment);

        job.run(today);
        assertThat(countOutbox(MISSING, shipment)).isZero();
        assertThat(countOutbox(OVERDUE, shipment)).isZero();
    }

    private void assertEtaDate(String event, UUID shipment, LocalDate eta) throws Exception {
        List<String> sent = jdbc.queryForList("SELECT payload::text FROM outbox_event WHERE event_type = ? "
                + "AND key = ?", String.class, event, shipment.toString());
        assertThat(sent).isNotEmpty();
        for (String text : sent) {
            JsonNode envelope = JSON.readTree(text);
            assertThat(EventSchemas.validate(event, envelope)).isEmpty();
            assertThat(envelope.path("payload").path("etaDate").asString()).isEqualTo(eta.toString());
        }
    }

    /** Chứng từ của đối tác đang chờ duyệt: người nhận nhắc là người tạo lô, không phải tài khoản đối tác. */
    @Test
    void aPendingPartnerDocumentRemindsTheShipmentCreatorNotThePartner() {
        LocalDate today = LocalDate.of(2026, 12, 20);
        UUID shipment = seaShipmentWithEta(today.plusDays(5));
        UUID partnerUser = UUID.randomUUID();
        UUID doc = insertDocument(UUID.randomUUID(), UUID.randomUUID(), insertBranch(), "SUBMITTED", partnerUser,
                partnerUser);
        jdbc.update("UPDATE document SET source = 'PARTNER', shipment_id = ? WHERE id = ?", shipment, doc);

        job.run(today);

        UUID creator = jdbc.queryForObject("SELECT created_by FROM shipment WHERE id = ?", UUID.class, shipment);
        assertThat(jdbc.queryForList("SELECT DISTINCT recipient_user_id FROM shipment_reminder_log "
                + "WHERE shipment_id = ?", UUID.class, shipment)).containsExactly(creator);
    }

    private UUID seaShipmentWithEta(LocalDate eta) {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID order = insertRefOrder(partner, branch, "USD");
        UUID shipment = insertShipment(order, partner, branch, "IN_TRANSIT");
        jdbc.update("UPDATE shipment SET eta = ? WHERE id = ?",
                java.sql.Timestamp.from(eta.atStartOfDay(ZONE).toInstant()), shipment);
        return shipment;
    }

    private long reminderRows(UUID shipment) {
        Long n = jdbc.queryForObject("SELECT COUNT(*) FROM shipment_reminder_log WHERE shipment_id = ?", Long.class,
                shipment);
        return n == null ? 0 : n;
    }
}
