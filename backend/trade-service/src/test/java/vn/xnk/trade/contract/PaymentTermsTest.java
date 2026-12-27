package vn.xnk.trade.contract;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.trade.contract.ContractDtos.PaymentTermDto;

/** Quy tắc điều khoản thanh toán (thiết kế F1): số dòng, tỷ lệ, tổng đúng 100, số ngày. */
class PaymentTermsTest {

    @Test
    void missingOrEmptyMeansNoTerms() {
        assertThat(PaymentTerms.parse(null)).isEmpty();
        assertThat(PaymentTerms.parse(List.of())).isEmpty();
    }

    @Test
    void keepsTheOrderAndNormalisesPercent() {
        List<PaymentTerm> terms = PaymentTerms.parse(List.of(row("33.33", 0), row("33.3", 30), row("33.37", 365)));

        assertThat(PaymentTerms.view(terms)).containsExactly(row("33.33", 0), row("33.30", 30), row("33.37", 365));
    }

    @Test
    void tenRowsAreAllowedAndElevenAreNot() {
        assertThat(PaymentTerms.parse(Collections.nCopies(10, row("10", 5)))).hasSize(10);
        assertRejected(Collections.nCopies(11, row("9", 5)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"99.99", "100.01"})
    void theSumMustBeExactlyOneHundred(String percent) {
        assertRejected(List.of(row(percent, 0)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "0.00", "-1", "1.234", "abc", "", "1e2"})
    void aBadPercentIsRejectedEvenWhenTheRestAddsUp(String percent) {
        assertRejected(List.of(row(percent, 0), row("100", 0)));
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 366})
    void daysOutsideTheRangeAreRejected(int days) {
        assertRejected(List.of(row("100", days)));
    }

    @Test
    void missingValuesAreRejected() {
        assertRejected(List.of(new PaymentTermDto(null, PaymentTrigger.BL_DATE, 1)));
        assertRejected(List.of(new PaymentTermDto("100", null, 1)));
        assertRejected(List.of(new PaymentTermDto("100", PaymentTrigger.BL_DATE, null)));
        assertRejected(Arrays.asList((PaymentTermDto) null));
    }

    private static void assertRejected(List<PaymentTermDto> rows) {
        ApiException ex = catchThrowableOfType(ApiException.class, () -> PaymentTerms.parse(rows));
        assertThat(ex).isNotNull();
        assertThat(ex.getCode()).isEqualTo(ErrorCode.VALIDATION_ERROR);
        assertThat(ex.getFieldErrors()).singleElement()
                .satisfies(e -> assertThat(e.field()).isEqualTo("paymentTerms"));
    }

    private static PaymentTermDto row(String percent, int days) {
        return new PaymentTermDto(percent, PaymentTrigger.BL_DATE, days);
    }
}
