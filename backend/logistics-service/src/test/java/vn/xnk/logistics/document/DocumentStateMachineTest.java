package vn.xnk.logistics.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.document.DocumentStateMachine.Action;

/** Máy trạng thái chứng từ (data-model.md mục 3, Máy trạng thái chứng từ). Thuần logic, không cần cơ sở dữ liệu. */
class DocumentStateMachineTest {

    @ParameterizedTest(name = "{0} --{1}--> {2}")
    @CsvSource({
            "DRAFT, SUBMIT, SUBMITTED",
            "REJECTED, SUBMIT, SUBMITTED",
            "SUBMITTED, APPROVE, APPROVED",
            "SUBMITTED, REJECT, REJECTED",
            "APPROVED, SUPERSEDE, SUPERSEDED"
    })
    void allowsTheDocumentedTransitions(DocumentStatus from, Action action, DocumentStatus to) {
        assertThat(DocumentStateMachine.next(from, action, "lý do")).isEqualTo(to);
    }

    @ParameterizedTest(name = "{0} khong duoc {1}")
    @CsvSource({
            "DRAFT, APPROVE",
            "DRAFT, REJECT",
            "DRAFT, SUPERSEDE",
            "SUBMITTED, SUBMIT",
            "SUBMITTED, SUPERSEDE",
            "APPROVED, APPROVE",
            "APPROVED, REJECT",
            "APPROVED, SUBMIT",
            "REJECTED, APPROVE",
            "REJECTED, REJECT",
            "SUPERSEDED, SUBMIT"
    })
    void rejectsIllegalTransitions(DocumentStatus from, Action action) {
        assertThatThrownBy(() -> DocumentStateMachine.next(from, action, "lý do"))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ErrorCode.INVALID_STATE_TRANSITION);
    }

    @Test
    void rejectRequiresANonBlankReason() {
        assertThatThrownBy(() -> DocumentStateMachine.next(DocumentStatus.SUBMITTED, Action.REJECT, "   "))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @ParameterizedTest
    @EnumSource(value = DocumentStatus.class, names = {"DRAFT", "REJECTED"})
    void onlyDraftAndRejectedAreEditable(DocumentStatus status) {
        assertThat(DocumentStateMachine.isEditable(status)).isTrue();
    }

    @ParameterizedTest
    @EnumSource(value = DocumentStatus.class, names = {"SUBMITTED", "APPROVED", "SUPERSEDED"})
    void submittedApprovedAndSupersededAreReadOnly(DocumentStatus status) {
        assertThat(DocumentStateMachine.isEditable(status)).isFalse();
    }
}
