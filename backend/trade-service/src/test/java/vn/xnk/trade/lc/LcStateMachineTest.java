package vn.xnk.trade.lc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static vn.xnk.trade.lc.LcStatus.ACCEPTED;
import static vn.xnk.trade.lc.LcStatus.CANCELLED;
import static vn.xnk.trade.lc.LcStatus.DISCREPANT;
import static vn.xnk.trade.lc.LcStatus.DRAFT;
import static vn.xnk.trade.lc.LcStatus.ISSUED;
import static vn.xnk.trade.lc.LcStatus.PAID;
import static vn.xnk.trade.lc.LcStatus.PRESENTED;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Máy trạng thái L/C (thiết kế F6): mọi cặp trạng thái, ghi chú bắt buộc, trạng thái sửa được. */
class LcStateMachineTest {

    private record Step(LcStatus from, LcStatus to) {
    }

    private static final List<Step> ALLOWED = List.of(
            new Step(DRAFT, ISSUED), new Step(DRAFT, CANCELLED),
            new Step(ISSUED, PRESENTED), new Step(ISSUED, CANCELLED),
            new Step(PRESENTED, ACCEPTED), new Step(PRESENTED, DISCREPANT),
            new Step(DISCREPANT, PRESENTED), new Step(ACCEPTED, PAID));

    @Test
    void onlyTheListedTransitionsAreAllowed() {
        for (LcStatus from : LcStatus.values()) {
            for (LcStatus to : LcStatus.values()) {
                if (ALLOWED.contains(new Step(from, to))) {
                    assertThat(LcStateMachine.move(from, to, "ghi chú")).isEqualTo(to);
                } else {
                    ApiException ex = catchThrowableOfType(ApiException.class,
                            () -> LcStateMachine.move(from, to, "ghi chú"));
                    assertThat(ex).as("%s -> %s", from, to).isNotNull();
                    assertThat(ex.getCode()).isEqualTo(ErrorCode.INVALID_STATE_TRANSITION);
                }
            }
        }
    }

    @Test
    void discrepantAndCancelledNeedANote() {
        for (Step step : List.of(new Step(PRESENTED, DISCREPANT), new Step(ISSUED, CANCELLED))) {
            ApiException ex = catchThrowableOfType(ApiException.class,
                    () -> LcStateMachine.move(step.from(), step.to(), " "));
            assertThat(ex.getCode()).isEqualTo(ErrorCode.VALIDATION_ERROR);
            assertThat(ex.getFieldErrors()).singleElement()
                    .satisfies(e -> assertThat(e.field()).isEqualTo("note"));
        }
        assertThat(LcStateMachine.move(DRAFT, ISSUED, null)).isEqualTo(ISSUED);
    }

    @ParameterizedTest
    @EnumSource(LcStatus.class)
    void contentIsEditableOnlyInDraftAndIssued(LcStatus status) {
        if (status == DRAFT || status == ISSUED) {
            assertThatCode(() -> LcStateMachine.requireEditable(status)).doesNotThrowAnyException();
        } else {
            assertThat(catchThrowableOfType(ApiException.class, () -> LcStateMachine.requireEditable(status))
                    .getCode()).isEqualTo(ErrorCode.INVALID_STATE_TRANSITION);
        }
    }
}
