package vn.xnk.trade.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static vn.xnk.trade.order.OrderStatus.APPROVED;
import static vn.xnk.trade.order.OrderStatus.CANCELLED;
import static vn.xnk.trade.order.OrderStatus.COMPLETED;
import static vn.xnk.trade.order.OrderStatus.DRAFT;
import static vn.xnk.trade.order.OrderStatus.IN_FULFILLMENT;
import static vn.xnk.trade.order.OrderStatus.REJECTED;
import static vn.xnk.trade.order.OrderStatus.SUBMITTED;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Máy trạng thái đơn hàng (data-model.md mục 2): chuyển hợp lệ và chuyển sai. */
class OrderStateMachineTest {

    @Test
    void submitMovesDraftToSubmitted() {
        assertThat(OrderStateMachine.submit(DRAFT)).isEqualTo(SUBMITTED);
    }

    @Test
    void approveMovesSubmittedToApproved() {
        assertThat(OrderStateMachine.approve(SUBMITTED)).isEqualTo(APPROVED);
    }

    @Test
    void rejectMovesSubmittedToRejected() {
        assertThat(OrderStateMachine.reject(SUBMITTED)).isEqualTo(REJECTED);
    }

    @ParameterizedTest
    @CsvSource({"DRAFT", "SUBMITTED", "APPROVED"})
    void cancelIsAllowedUntilFulfilment(OrderStatus from) {
        assertThat(OrderStateMachine.cancel(from)).isEqualTo(CANCELLED);
    }

    @Test
    void fulfilmentFollowsShipmentEvents() {
        assertThat(OrderStateMachine.startFulfilment(APPROVED)).isEqualTo(IN_FULFILLMENT);
        assertThat(OrderStateMachine.complete(IN_FULFILLMENT)).isEqualTo(COMPLETED);
    }

    @ParameterizedTest
    @CsvSource({"SUBMITTED", "APPROVED", "REJECTED", "CANCELLED", "IN_FULFILLMENT", "COMPLETED"})
    void submitFromAnyOtherStateIsInvalid(OrderStatus from) {
        assertInvalid(() -> OrderStateMachine.submit(from));
    }

    @ParameterizedTest
    @CsvSource({"DRAFT", "APPROVED", "REJECTED", "CANCELLED"})
    void approveFromAnyOtherStateIsInvalid(OrderStatus from) {
        assertInvalid(() -> OrderStateMachine.approve(from));
    }

    @ParameterizedTest
    @CsvSource({"DRAFT", "APPROVED", "REJECTED"})
    void rejectFromAnyOtherStateIsInvalid(OrderStatus from) {
        assertInvalid(() -> OrderStateMachine.reject(from));
    }

    @ParameterizedTest
    @CsvSource({"IN_FULFILLMENT", "COMPLETED", "CANCELLED", "REJECTED"})
    void cancelAfterFulfilmentOrCancellationIsInvalid(OrderStatus from) {
        assertInvalid(() -> OrderStateMachine.cancel(from));
    }

    @Test
    void completeOnlyFromInFulfilment() {
        assertInvalid(() -> OrderStateMachine.complete(APPROVED));
    }

    @Test
    void draftAndRejectedOrdersAreEditableAndReturnToDraft() {
        assertThat(OrderStateMachine.afterEdit(DRAFT)).isEqualTo(DRAFT);
        assertThat(OrderStateMachine.afterEdit(REJECTED)).isEqualTo(DRAFT);
    }

    @ParameterizedTest
    @CsvSource({"SUBMITTED", "APPROVED", "IN_FULFILLMENT", "COMPLETED", "CANCELLED"})
    void otherOrdersAreNotEditable(OrderStatus from) {
        assertInvalid(() -> OrderStateMachine.afterEdit(from));
    }

    private static void assertInvalid(org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.INVALID_STATE_TRANSITION));
    }
}
