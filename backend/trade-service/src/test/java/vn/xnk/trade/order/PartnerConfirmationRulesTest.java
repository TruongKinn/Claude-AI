package vn.xnk.trade.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Quy tắc phản hồi của đối tác (thiết kế F4). */
class PartnerConfirmationRulesTest {

    @ParameterizedTest
    @EnumSource(value = PartnerConfirmation.class, names = {"PENDING", "CHANGE_REQUESTED"})
    void pendingAndChangeRequestedMoveToEitherDecision(PartnerConfirmation from) {
        assertThat(PartnerConfirmationRules.respond(OrderStatus.APPROVED, from, PartnerDecision.CONFIRMED, null))
                .isEqualTo(PartnerConfirmation.CONFIRMED);
        assertThat(PartnerConfirmationRules.respond(OrderStatus.IN_FULFILLMENT, from,
                PartnerDecision.CHANGE_REQUESTED, "Sai số lượng")).isEqualTo(PartnerConfirmation.CHANGE_REQUESTED);
    }

    @ParameterizedTest
    @EnumSource(PartnerDecision.class)
    void confirmedIsTerminal(PartnerDecision decision) {
        assertCode(ErrorCode.INVALID_STATE_TRANSITION, OrderStatus.APPROVED, PartnerConfirmation.CONFIRMED,
                decision, "ghi chú");
    }

    @ParameterizedTest
    @EnumSource(value = OrderStatus.class, mode = EnumSource.Mode.EXCLUDE, names = {"APPROVED", "IN_FULFILLMENT"})
    void otherOrderStatusesCannotBeAnswered(OrderStatus status) {
        assertCode(ErrorCode.INVALID_STATE_TRANSITION, status, PartnerConfirmation.PENDING,
                PartnerDecision.CONFIRMED, null);
    }

    @Test
    void aChangeRequestNeedsANote() {
        for (String note : new String[] {null, "", "   "}) {
            ApiException ex = assertCode(ErrorCode.VALIDATION_ERROR, OrderStatus.APPROVED,
                    PartnerConfirmation.PENDING, PartnerDecision.CHANGE_REQUESTED, note);
            assertThat(ex.getFieldErrors()).singleElement()
                    .satisfies(e -> assertThat(e.field()).isEqualTo("note"));
        }
    }

    private static ApiException assertCode(ErrorCode code, OrderStatus order, PartnerConfirmation current,
            PartnerDecision decision, String note) {
        ApiException ex = catchThrowableOfType(ApiException.class,
                () -> PartnerConfirmationRules.respond(order, current, decision, note));
        assertThat(ex).isNotNull();
        assertThat(ex.getCode()).isEqualTo(code);
        return ex;
    }
}
