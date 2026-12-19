package vn.xnk.common.jobs;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Kiểm tra cron, múi giờ và chu kỳ tối thiểu khi sửa lịch. */
class JobScheduleValidationTest {

    @Test
    void aValidCronAndIanaZoneAreAccepted() {
        assertThatCode(() -> JobScheduleService.validate("0 0 9 * * *", "Asia/Ho_Chi_Minh")).doesNotThrowAnyException();
        assertThatCode(() -> JobScheduleService.validate("*/5 * * * * *", "Asia/Ho_Chi_Minh"))
                .doesNotThrowAnyException();
    }

    @Test
    void aFiveFieldCronIsRejected() {
        assertInvalid("0 0 9 * *", "Asia/Ho_Chi_Minh");
    }

    @Test
    void garbageCronIsRejected() {
        assertInvalid("khong phai cron", "Asia/Ho_Chi_Minh");
    }

    @Test
    void anUnknownZoneIsRejected() {
        assertInvalid("0 0 9 * * *", "Mars/Olympus");
    }

    @Test
    void anOffsetZoneIsRejectedBecauseOnlyRegionIdsAreSupported() {
        assertInvalid("0 0 9 * * *", "+07:00");
    }

    @Test
    void aScheduleFasterThanFiveSecondsIsRejected() {
        assertInvalid("* * * * * *", "UTC");
    }

    private static void assertInvalid(String cron, String zone) {
        assertThatThrownBy(() -> JobScheduleService.validate(cron, zone))
                .isInstanceOfSatisfying(ApiException.class, ex -> org.assertj.core.api.Assertions.assertThat(
                        ex.getCode()).isEqualTo(ErrorCode.VALIDATION_ERROR));
    }
}
