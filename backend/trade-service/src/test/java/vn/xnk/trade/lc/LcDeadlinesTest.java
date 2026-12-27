package vn.xnk.trade.lc;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.xnk.trade.lc.LcSamples.EXPIRY;
import static vn.xnk.trade.lc.LcSamples.LATEST_SHIPMENT;
import static vn.xnk.trade.lc.LcSamples.lc;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import vn.xnk.trade.lc.LcDeadlines.Deadline;

/** Hạn xuất trình, hạn phải theo dõi theo trạng thái, và mốc nhắc 7, 3, 1, 0 (thiết kế F6). */
class LcDeadlinesTest {

    @Test
    void presentationIsTheEarlierOfExpiryAndShipmentPlusDays() {
        assertThat(LcDeadlines.presentation(EXPIRY, null, 21)).isNull();
        assertThat(LcDeadlines.presentation(EXPIRY, LocalDate.of(2026, 2, 1), 21))
                .isEqualTo(LocalDate.of(2026, 2, 22));
        assertThat(LcDeadlines.presentation(EXPIRY, LocalDate.of(2026, 2, 27), 21)).isEqualTo(EXPIRY);
        assertThat(LcDeadlines.presentation(EXPIRY, LocalDate.of(2026, 3, 1), 21)).isEqualTo(EXPIRY);
    }

    @Test
    void anIssuedLcWatchesShipmentUntilShippedThenPresentation() {
        assertThat(LcDeadlines.open(lc(LcStatus.ISSUED, null, null))).containsExactly(
                new Deadline(LcDeadlineType.LATEST_SHIPMENT, LATEST_SHIPMENT),
                new Deadline(LcDeadlineType.EXPIRY, EXPIRY));

        LetterOfCredit shipped = lc(LcStatus.ISSUED, null, LocalDate.of(2026, 2, 1));
        assertThat(LcDeadlines.open(shipped)).containsExactly(
                new Deadline(LcDeadlineType.PRESENTATION, LocalDate.of(2026, 2, 22)),
                new Deadline(LcDeadlineType.EXPIRY, EXPIRY));
        assertThat(LcDeadlines.next(shipped)).contains(
                new Deadline(LcDeadlineType.PRESENTATION, LocalDate.of(2026, 2, 22)));
    }

    @Test
    void aDiscrepantLcWatchesPresentationAndExpiryButNeverShipment() {
        assertThat(LcDeadlines.open(lc(LcStatus.DISCREPANT, null, null))).containsExactly(
                new Deadline(LcDeadlineType.EXPIRY, EXPIRY));
        assertThat(LcDeadlines.open(lc(LcStatus.DISCREPANT, null, LocalDate.of(2026, 2, 1))))
                .extracting(Deadline::type).containsExactly(LcDeadlineType.PRESENTATION, LcDeadlineType.EXPIRY);
    }

    @ParameterizedTest
    @EnumSource(value = LcStatus.class, mode = EnumSource.Mode.EXCLUDE, names = {"ISSUED", "DISCREPANT"})
    void otherStatusesHaveNoDeadline(LcStatus status) {
        assertThat(LcDeadlines.open(lc(status, null, LocalDate.of(2026, 2, 1)))).isEmpty();
        assertThat(LcDeadlines.next(lc(status, null, null))).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({"7,7", "6,7", "5,7", "4,7", "3,3", "2,3", "1,1", "0,0", "-1,0", "-7,0"})
    void theNearestApplicableMilestoneIsChosen(long daysLeft, int milestone) {
        assertThat(LcDeadlines.milestone(daysLeft)).hasValue(milestone);
    }

    @ParameterizedTest
    @ValueSource(longs = {8, 30, -8, -100})
    void nothingAppliesEarlyOrLongAfterTheDeadline(long daysLeft) {
        assertThat(LcDeadlines.milestone(daysLeft)).isEmpty();
    }
}
