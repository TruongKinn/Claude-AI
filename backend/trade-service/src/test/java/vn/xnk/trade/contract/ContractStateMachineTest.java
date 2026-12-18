package vn.xnk.trade.contract;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static vn.xnk.trade.contract.ContractStatus.APPROVED;
import static vn.xnk.trade.contract.ContractStatus.CANCELLED;
import static vn.xnk.trade.contract.ContractStatus.CLOSED;
import static vn.xnk.trade.contract.ContractStatus.DRAFT;
import static vn.xnk.trade.contract.ContractStatus.PENDING_APPROVAL;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Máy trạng thái hợp đồng (data-model.md mục 2): chuyển hợp lệ, chuyển sai, sửa hợp đồng đã duyệt. */
class ContractStateMachineTest {

    @Test
    void submitMovesDraftToPendingApproval() {
        assertThat(ContractStateMachine.submit(DRAFT)).isEqualTo(PENDING_APPROVAL);
    }

    @Test
    void approveMovesPendingToApproved() {
        assertThat(ContractStateMachine.approve(PENDING_APPROVAL)).isEqualTo(APPROVED);
    }

    @Test
    void rejectReturnsPendingToDraftSoTheOwnerCanFixAndResubmit() {
        assertThat(ContractStateMachine.reject(PENDING_APPROVAL)).isEqualTo(DRAFT);
    }

    @ParameterizedTest
    @CsvSource({"DRAFT", "PENDING_APPROVAL"})
    void cancelIsAllowedBeforeApproval(ContractStatus from) {
        assertThat(ContractStateMachine.cancel(from)).isEqualTo(CANCELLED);
    }

    @Test
    void closeMovesApprovedToClosed() {
        assertThat(ContractStateMachine.close(APPROVED)).isEqualTo(CLOSED);
    }

    @ParameterizedTest
    @CsvSource({"PENDING_APPROVAL", "APPROVED", "CLOSED", "CANCELLED", "REJECTED"})
    void submitFromAnyOtherStateIsInvalid(ContractStatus from) {
        assertInvalid(() -> ContractStateMachine.submit(from));
    }

    @ParameterizedTest
    @CsvSource({"DRAFT", "APPROVED", "CLOSED", "CANCELLED"})
    void approveFromAnyOtherStateIsInvalid(ContractStatus from) {
        assertInvalid(() -> ContractStateMachine.approve(from));
    }

    @ParameterizedTest
    @CsvSource({"DRAFT", "APPROVED", "CLOSED"})
    void rejectFromAnyOtherStateIsInvalid(ContractStatus from) {
        assertInvalid(() -> ContractStateMachine.reject(from));
    }

    @ParameterizedTest
    @CsvSource({"APPROVED", "CLOSED", "CANCELLED"})
    void cancelAfterApprovalOrClosingIsInvalid(ContractStatus from) {
        assertInvalid(() -> ContractStateMachine.cancel(from));
    }

    @ParameterizedTest
    @CsvSource({"DRAFT", "PENDING_APPROVAL", "CLOSED", "CANCELLED"})
    void closeOnlyAppliesToApproved(ContractStatus from) {
        assertInvalid(() -> ContractStateMachine.close(from));
    }

    @Test
    void editingDraftKeepsItDraft() {
        assertThat(ContractStateMachine.afterEdit(DRAFT, false)).isEqualTo(DRAFT);
        assertThat(ContractStateMachine.afterEdit(DRAFT, true)).isEqualTo(DRAFT);
    }

    @Test
    void editingApprovedValueOrPartnerReturnsItToPendingApproval() {
        assertThat(ContractStateMachine.afterEdit(APPROVED, true)).isEqualTo(PENDING_APPROVAL);
    }

    @Test
    void editingApprovedWithoutApprovalRelevantChangeIsInvalid() {
        assertInvalid(() -> ContractStateMachine.afterEdit(APPROVED, false));
    }

    @ParameterizedTest
    @CsvSource({"PENDING_APPROVAL", "CLOSED", "CANCELLED"})
    void editingWhilePendingClosedOrCancelledIsInvalid(ContractStatus from) {
        assertInvalid(() -> ContractStateMachine.afterEdit(from, true));
    }

    @Test
    void invalidTransitionCarriesStableCode() {
        assertThatThrownBy(() -> ContractStateMachine.approve(DRAFT))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.INVALID_STATE_TRANSITION));
    }

    private static void assertInvalid(org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.INVALID_STATE_TRANSITION));
    }
}
