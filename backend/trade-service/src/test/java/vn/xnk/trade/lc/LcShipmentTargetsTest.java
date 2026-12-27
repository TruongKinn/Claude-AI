package vn.xnk.trade.lc;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.xnk.trade.lc.LcSamples.lc;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Chọn L/C được điền ngày giao hàng (thiết kế F6): đúng đơn trước, rồi L/C ISSUED không gắn đơn duy nhất. */
class LcShipmentTargetsTest {

    private final UUID order = UUID.randomUUID();

    @Test
    void theLcOfTheOrderWinsOverAnUnlinkedOne() {
        LetterOfCredit linked = lc(LcStatus.ISSUED, order, null);
        LetterOfCredit unlinked = lc(LcStatus.ISSUED, null, null);

        assertThat(LcShipmentService.targets(List.of(unlinked, linked), order)).containsExactly(linked);
    }

    @Test
    void aSingleIssuedUnlinkedLcIsUsedWhenTheOrderHasNone() {
        LetterOfCredit unlinked = lc(LcStatus.ISSUED, null, null);
        LetterOfCredit otherOrder = lc(LcStatus.ISSUED, UUID.randomUUID(), null);
        LetterOfCredit draft = lc(LcStatus.DRAFT, null, null);

        assertThat(LcShipmentService.targets(List.of(otherOrder, draft, unlinked), order)).containsExactly(unlinked);
    }

    @Test
    void twoIssuedUnlinkedLcsAreAmbiguousEvenWhenOneAlreadyShipped() {
        LetterOfCredit shipped = lc(LcStatus.ISSUED, null, LocalDate.of(2026, 1, 5));
        LetterOfCredit waiting = lc(LcStatus.ISSUED, null, null);

        assertThat(LcShipmentService.targets(List.of(shipped, waiting), order)).isEmpty();
    }

    @Test
    void closedLcsOfTheOrderAreNotTouched() {
        assertThat(LcShipmentService.targets(List.of(lc(LcStatus.PAID, order, null)), order)).isEmpty();
        assertThat(LcShipmentService.targets(List.of(lc(LcStatus.CANCELLED, order, null)), order)).isEmpty();
    }

    @Test
    void anExistingDateIsNeverOverwritten() {
        LetterOfCredit lc = lc(LcStatus.ISSUED, order, LocalDate.of(2026, 1, 5));

        assertThat(lc.fillShippedDate(LocalDate.of(2026, 1, 9))).isFalse();
        assertThat(lc.getShippedDate()).isEqualTo(LocalDate.of(2026, 1, 5));
    }
}
