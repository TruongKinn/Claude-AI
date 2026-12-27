package vn.xnk.trade.lc;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.jobs.JobOutcome;
import vn.xnk.common.jobs.JobRunStatus;
import vn.xnk.trade.support.EventSchemas;
import vn.xnk.trade.support.TradeIntegrationTest;

/** Job nhắc hạn L/C (thiết kế F6): mốc 7, 3, 1, 0; chạy lại cùng ngày; lỡ ngày; đổi hạn; nhắc bù một lần khi hạn vừa qua. */
class LcDeadlineReminderIT extends TradeIntegrationTest {

    private static final String EVENT = "lc.deadline_approaching";
    /** Xa hiện tại để không đụng L/C của các lớp test khác dùng chung CSDL. */
    private static final LocalDate EXPIRY = LocalDate.of(2040, 6, 30);
    private static final LocalDate LATEST_SHIPMENT = LocalDate.of(2040, 5, 31);

    @Autowired
    private LcDeadlineReminderJob job;

    private UUID contract;

    @BeforeEach
    void fixtures() {
        contract = insertContract(insertPartner(), insertBranch(), "USD", "APPROVED", null);
    }

    @Test
    void eachMilestoneIsSentOnceEvenWhenTheJobRunsEveryDayAndTwiceADay() throws Exception {
        UUID lc = insertLc(contract, null, "ISSUED", LATEST_SHIPMENT, EXPIRY, null);

        for (int left = 10; left >= -2; left--) {
            run(LATEST_SHIPMENT.minusDays(left));
            run(LATEST_SHIPMENT.minusDays(left));
        }

        assertThat(reminders(lc)).containsExactly("LATEST_SHIPMENT 7", "LATEST_SHIPMENT 3", "LATEST_SHIPMENT 1",
                "LATEST_SHIPMENT 0");
        String envelope = outboxEvent(EVENT, lc);
        assertThat(EventSchemas.errors(EVENT, envelope)).isEmpty();
        JsonNode payload = JSON.readTree(envelope).path("payload");
        assertThat(payload.path("deadline").asString()).isEqualTo(LATEST_SHIPMENT.toString());
        assertThat(payload.path("contractId").asString()).isEqualTo(contract.toString());
    }

    @Test
    void aMissedMilestoneIsSentOnTheNextRunAndNeverSeveralAtOnce() throws Exception {
        UUID lc = insertLc(contract, null, "ISSUED", LATEST_SHIPMENT, EXPIRY, null);

        run(LATEST_SHIPMENT.minusDays(5));
        run(LATEST_SHIPMENT.minusDays(4));
        assertThat(reminders(lc)).containsExactly("LATEST_SHIPMENT 5");

        // Lỡ mốc 3: hôm còn 2 ngày gửi bù một lần, rồi mốc 1 vẫn đúng ngày.
        run(LATEST_SHIPMENT.minusDays(2));
        run(LATEST_SHIPMENT.minusDays(1));
        assertThat(reminders(lc)).containsExactly("LATEST_SHIPMENT 5", "LATEST_SHIPMENT 2", "LATEST_SHIPMENT 1");
    }

    @Test
    void aDeadlineMissedCompletelyGetsExactlyOneCatchUpNotice() throws Exception {
        UUID lc = insertLc(contract, null, "ISSUED", LATEST_SHIPMENT, EXPIRY, null);
        run(LATEST_SHIPMENT.minusDays(1));

        // Job không chạy đúng ngày hạn.
        for (int late = 2; late <= 9; late++) {
            run(LATEST_SHIPMENT.plusDays(late));
        }

        assertThat(reminders(lc)).containsExactly("LATEST_SHIPMENT 1", "LATEST_SHIPMENT -2");
        assertThat(EventSchemas.errors(EVENT, outboxEvent(EVENT, lc))).isEmpty();
        assertThat(count("SELECT count(*) FROM lc_reminder_log WHERE lc_id = ? AND milestone = 0", lc)).isEqualTo(1);
    }

    @Test
    void theCatchUpWindowEndsSevenDaysAfterTheDeadlineIncludingExpiry() throws Exception {
        UUID lc = insertLc(contract, null, "ISSUED", LATEST_SHIPMENT, EXPIRY, null);

        run(EXPIRY.plusDays(8));
        assertThat(reminders(lc)).isEmpty();
        run(EXPIRY.plusDays(7));
        assertThat(reminders(lc)).containsExactly("EXPIRY -7");
    }

    @Test
    void aShippedDateFilledLateStillAnnouncesThePassedPresentationDeadline() throws Exception {
        UUID lc = insertLc(contract, null, "ISSUED", LATEST_SHIPMENT, EXPIRY, null);
        LocalDate shipped = LocalDate.of(2040, 5, 10);
        LocalDate today = shipped.plusDays(21 + 4);
        jdbc.update("UPDATE letter_of_credit SET shipped_date = ? WHERE id = ?", shipped, lc);

        run(today);
        run(today.plusDays(1));

        assertThat(reminders(lc)).containsExactly("PRESENTATION -4");
    }

    @Test
    void aShippedLcIsRemindedOfPresentationAndExpiryInsteadOfShipment() throws Exception {
        LocalDate shipped = LocalDate.of(2040, 5, 20);
        UUID lc = insertLc(contract, null, "DISCREPANT", LATEST_SHIPMENT, EXPIRY, shipped);

        run(shipped.plusDays(21 - 3));
        run(EXPIRY);

        assertThat(reminders(lc)).containsExactly("PRESENTATION 3", "EXPIRY 0");
    }

    @Test
    void anAmendedDeadlineStartsItsMilestonesAgain() throws Exception {
        UUID lc = insertLc(contract, null, "ISSUED", LATEST_SHIPMENT, EXPIRY, null);
        run(LATEST_SHIPMENT.minusDays(3));

        LocalDate extended = LATEST_SHIPMENT.plusDays(4);
        jdbc.update("UPDATE letter_of_credit SET latest_shipment_date = ? WHERE id = ?", extended, lc);
        run(LATEST_SHIPMENT.minusDays(3));
        run(LATEST_SHIPMENT.plusDays(1));

        assertThat(reminders(lc)).containsExactly("LATEST_SHIPMENT 3", "LATEST_SHIPMENT 7", "LATEST_SHIPMENT 3");
    }

    @Test
    void closedAndDraftLcsAreIgnored() throws Exception {
        for (String status : List.of("DRAFT", "PRESENTED", "ACCEPTED", "PAID", "CANCELLED")) {
            UUID lc = insertLc(contract, null, status, LATEST_SHIPMENT, EXPIRY, LocalDate.of(2040, 5, 20));
            run(EXPIRY.minusDays(1));
            assertThat(reminders(lc)).as(status).isEmpty();
        }
    }

    private void run(LocalDate today) {
        JobOutcome outcome = job.run(today);
        assertThat(outcome.status()).as(outcome.errorMessage()).isEqualTo(JobRunStatus.SUCCESS);
    }

    /** Các nhắc đã phát của L/C theo thứ tự ghi: "loại hạn số-ngày-còn-lại". */
    private List<String> reminders(UUID lc) {
        return jdbc.queryForList("""
                SELECT (payload->'payload'->>'deadlineType') || ' ' || (payload->'payload'->>'daysLeft')
                FROM outbox_event WHERE event_type = ? AND key = ? ORDER BY seq""", String.class, EVENT,
                lc.toString());
    }
}
