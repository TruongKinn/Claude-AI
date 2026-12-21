package vn.xnk.logistics.reminder;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * Job nhắc chứng từ: lô còn 5 ngày tới ETA và thiếu chứng từ bắt buộc thì phát một sự kiện cho mỗi loại thiếu;
 * chạy lại cùng ngày không phát thêm; quá ETA phát một nhắc gộp.
 */
class ShipmentReminderJobIT extends LogisticsIntegrationTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String MISSING = "shipment.document_missing";
    private static final String OVERDUE = "shipment.overdue_documents";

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
