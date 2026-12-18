package vn.xnk.master.threshold;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import vn.xnk.master.support.MasterIntegrationTest;
import vn.xnk.master.threshold.ThresholdDtos.ThresholdView;
import vn.xnk.master.threshold.ThresholdDtos.ThresholdWrite;

/**
 * Ngưỡng giá trị hợp đồng cần Giám đốc XNK duyệt (FR-007, contracts master-service.yaml, tag tax). Ngưỡng có ngày
 * hiệu lực: với một ngày nghiệp vụ, ngưỡng đang hiệu lực là dòng có {@code effective_from} muộn nhất không vượt
 * quá ngày đó.
 */
class ApprovalThresholdIT extends MasterIntegrationTest {

    @Autowired
    private ApprovalThresholdService thresholds;

    @Test
    void seededUsdThresholdIsInForce() {
        assertThat(thresholds.effectiveAt("USD", LocalDate.of(2026, 12, 18)))
                .map(ThresholdView::amount)
                .hasValue("100000.0000");
    }

    @Test
    void lookupReturnsTheRowInForceOnTheRequestedDate() {
        thresholds.set(new ThresholdWrite("JPY", "1000000.0000", LocalDate.of(2025, 1, 1)));
        thresholds.set(new ThresholdWrite("JPY", "1500000.0000", LocalDate.of(2026, 6, 1)));

        assertThat(thresholds.effectiveAt("JPY", LocalDate.of(2024, 12, 31))).isEmpty();
        assertThat(thresholds.effectiveAt("JPY", LocalDate.of(2025, 1, 1))).map(ThresholdView::amount)
                .hasValue("1000000.0000");
        assertThat(thresholds.effectiveAt("JPY", LocalDate.of(2026, 5, 31))).map(ThresholdView::amount)
                .hasValue("1000000.0000");
        assertThat(thresholds.effectiveAt("JPY", LocalDate.of(2026, 6, 1))).map(ThresholdView::amount)
                .hasValue("1500000.0000");
    }

    @Test
    void lookupForCurrencyWithoutThresholdIsEmpty() {
        Optional<ThresholdView> view = thresholds.effectiveAt("GBP", LocalDate.of(2026, 12, 18));
        assertThat(view).isEmpty();
    }

    @Test
    void putStoresThresholdAndGetListsIt() throws Exception {
        TestUser admin = insertUserWithPermissions("user:manage");
        TestUser reader = insertUserWithPermissions("contract:read");

        mvc.perform(put("/api/master/v1/approval-thresholds")
                        .header("Authorization", "Bearer " + internalToken(admin.sub()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currency\":\"JPY\",\"amount\":\"2000000.0000\",\"effectiveFrom\":\"2027-01-01\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount").value("2000000.0000"));

        mvc.perform(get("/api/master/v1/approval-thresholds")
                        .header("Authorization", "Bearer " + internalToken(reader.sub())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.currency == 'JPY' && @.effectiveFrom == '2027-01-01')].amount")
                        .value("2000000.0000"));
    }

    @Test
    void unknownCurrencyIsRejected() throws Exception {
        TestUser admin = insertUserWithPermissions("user:manage");

        mvc.perform(put("/api/master/v1/approval-thresholds")
                        .header("Authorization", "Bearer " + internalToken(admin.sub()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currency\":\"XXX\",\"amount\":\"1.0000\",\"effectiveFrom\":\"2027-01-01\"}"))
                .andExpect(status().isUnprocessableEntity());
    }
}
