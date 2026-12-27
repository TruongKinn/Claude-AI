package vn.xnk.finance.ledger;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Biên các nhóm tuổi nợ. */
class AccountAgingBucketTest {

    private static final LocalDate AS_OF = LocalDate.of(2026, 12, 26);

    @ParameterizedTest
    @CsvSource({"-5,NOT_DUE", "0,NOT_DUE", "1,DAYS_1_30", "30,DAYS_1_30", "31,DAYS_31_60", "60,DAYS_31_60",
            "61,DAYS_61_90", "90,DAYS_61_90", "91,OVER_90"})
    void boundaries(int daysOverdue, AccountAgingService.Bucket expected) {
        assertThat(AccountAgingService.Bucket.of(AS_OF.minusDays(daysOverdue), AS_OF)).isEqualTo(expected);
    }

    @Test
    void missingDueDateHasItsOwnBucket() {
        assertThat(AccountAgingService.Bucket.of(null, AS_OF)).isEqualTo(AccountAgingService.Bucket.NO_DUE_DATE);
    }
}
