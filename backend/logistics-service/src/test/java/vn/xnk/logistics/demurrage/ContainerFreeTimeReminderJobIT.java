package vn.xnk.logistics.demurrage;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.jobs.JobRunService;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.logistics.support.EventSchemas;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/** Job nhắc phí lưu container: mốc 3..0 ngày, quá hạn mỗi ngày, không trùng trong ngày, bỏ qua lô đã hủy. */
class ContainerFreeTimeReminderJobIT extends LogisticsIntegrationTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final LocalDate ATA = LocalDate.of(2026, 11, 1);
    /** 7 ngày miễn phí từ 01/11. */
    private static final LocalDate LAST_FREE = LocalDate.of(2026, 11, 7);
    private static final String EXPIRING = ContainerFreeTimeReminderJob.EVENT_EXPIRING;
    private static final String EXCEEDED = ContainerFreeTimeReminderJob.EVENT_EXCEEDED;

    @Autowired
    private ContainerFreeTimeReminderJob job;

    @Autowired
    private JobRunService jobRuns;

    @Test
    void remindsFromThreeDaysLeftAndOncePerDay() throws Exception {
        UUID shipment = shipment("ARRIVED");
        insertContainer(shipment, "MSCU0000001", null, null);

        job.run(LAST_FREE.minusDays(4));
        assertThat(events(EXPIRING, shipment)).isEmpty();

        job.run(LAST_FREE.minusDays(3));
        job.run(LAST_FREE.minusDays(3));
        List<JsonNode> first = events(EXPIRING, shipment);
        assertThat(first).hasSize(1);
        assertThat(EventSchemas.validate(EXPIRING, first.get(0))).isEmpty();
        JsonNode payload = first.get(0).path("payload");
        assertThat(payload.path("containerNo").asString()).isEqualTo("MSCU0000001");
        assertThat(payload.path("kind").asString()).isEqualTo("DEMURRAGE");
        assertThat(payload.path("lastFreeDate").asString()).isEqualTo(LAST_FREE.toString());
        assertThat(payload.path("days").asInt()).isEqualTo(3);

        // Lỡ hai ngày rồi chạy lại đúng ngày cuối: vẫn nhắc, với số ngày còn lại của hôm đó.
        job.run(LAST_FREE);
        assertThat(events(EXPIRING, shipment)).hasSize(2);
        assertThat(events(EXCEEDED, shipment)).isEmpty();
    }

    @Test
    void exceededIsSentEveryDayWithTheDaysOver() throws Exception {
        UUID shipment = shipment("CUSTOMS_CLEARANCE");
        insertContainer(shipment, "MSCU0000001", null, null);

        job.run(LAST_FREE.plusDays(1));
        job.run(LAST_FREE.plusDays(1));
        job.run(LAST_FREE.plusDays(2));

        List<JsonNode> sent = events(EXCEEDED, shipment);
        assertThat(sent).extracting(e -> e.path("payload").path("days").asInt()).containsExactlyInAnyOrder(1, 2);
        assertThat(EventSchemas.validate(EXCEEDED, sent.get(0))).isEmpty();
        assertThat(events(EXPIRING, shipment)).isEmpty();
    }

    @Test
    void eachContainerIsRemindedAndRecreatingOneDoesNotRepeatTheReminder() {
        UUID shipment = shipment("ARRIVED");
        UUID first = insertContainer(shipment, "MSCU0000001", null, null);
        insertContainer(shipment, "MSCU0000002", null, null);

        job.run(LAST_FREE);
        assertThat(countOutbox(EXPIRING, shipment)).isEqualTo(2);

        jdbc.update("DELETE FROM container WHERE id = ?", first);
        insertContainer(shipment, "MSCU0000001", null, null);
        job.run(LAST_FREE);
        assertThat(countOutbox(EXPIRING, shipment)).isEqualTo(2);
    }

    @Test
    void deliveredShipmentsAreRemindedOnlyToReturnTheEmptyContainer() throws Exception {
        UUID shipment = shipment("CLOSED");
        insertContainer(shipment, "MSCU0000001", ATA, null);
        insertContainer(shipment, "MSCU0000002", ATA, ATA.plusDays(1));
        insertContainer(shipment, "MSCU0000003", null, null);

        job.run(LAST_FREE.plusDays(1));

        List<JsonNode> sent = events(EXCEEDED, shipment);
        assertThat(sent).hasSize(1);
        assertThat(sent.get(0).path("payload").path("kind").asString()).isEqualTo("DETENTION");
        assertThat(sent.get(0).path("payload").path("containerNo").asString()).isEqualTo("MSCU0000001");
    }

    @Test
    void cancelledShipmentsAreSkipped() {
        UUID shipment = shipment("CANCELLED");
        insertContainer(shipment, "MSCU0000001", ATA, null);

        job.run(LAST_FREE.plusDays(1));
        assertThat(countOutbox(EXCEEDED, shipment)).isZero();
    }

    @Test
    void theJobIsRegisteredAndCanBeRunManually() {
        UUID shipment = shipment("ARRIVED");
        insertContainer(shipment, "MSCU0000001", null, null);

        jobRuns.runManually(ContainerFreeTimeReminderJob.JOB, UUID.randomUUID().toString());
        assertThat(countOutbox(EXCEEDED, shipment)).isEqualTo(1);
    }

    private UUID shipment(String status) {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        UUID id = insertShipment(insertRefOrder(partner, branch, "USD"), partner, branch, status);
        jdbc.update("UPDATE shipment SET ata = ?, demurrage_free_days = 7, detention_free_days = 7 WHERE id = ?",
                Timestamp.from(ATA.atStartOfDay(BusinessDates.ZONE).toInstant()), id);
        return id;
    }

    private List<JsonNode> events(String type, UUID shipment) {
        return jdbc.queryForList("SELECT payload::text FROM outbox_event WHERE event_type = ? AND key = ?",
                String.class, type, shipment.toString()).stream().map(JSON::readTree).toList();
    }
}
