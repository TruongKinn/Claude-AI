package vn.xnk.finance.recon;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * Tải tệp đối soát (FR-022): dòng khớp với công nợ mở của đơn tạo thanh toán {@code RECON_FILE}; dòng không khớp được
 * đếm và không tạo thanh toán. Thiếu Idempotency-Key thì từ chối.
 */
class ReconciliationImportIT extends FinanceIntegrationTest {

    @Test
    void matchedLinesBecomeReconFilePaymentsAndUnmatchedLinesAreCounted() throws Exception {
        LocalDate today = LocalDate.now(BusinessDates.ZONE);
        UUID branch = UUID.randomUUID();
        UUID partner = UUID.randomUUID();
        String orderNo = "DH-" + suffix();
        UUID order = insertRefOrder(orderNo, partner, branch, "USD", "EXPORT");
        UUID item = insertAccountItem("AR", partner, branch, order, "USD", "100.00", "100.00", today, null, "OPEN");
        insertExchangeRate("USD", today, "25000", false);
        String token = register(internal(sub(), Set.of("payment:record"), branch));
        String csv = "order_no,amount,currency,paid_at\n"
                + orderNo + ",100.00,USD," + today + "T03:00:00Z\n"
                + "DH-khong-ton-tai,50.00,USD," + today + "T03:00:00Z\n";

        mvc.perform(multipart(API + "/reconciliation-files")
                        .file(new MockMultipartFile("file", "recon.csv", "text/csv",
                                csv.getBytes(StandardCharsets.UTF_8)))
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("DONE"))
                .andExpect(jsonPath("$.totalRows").value(2))
                .andExpect(jsonPath("$.matchedRows").value(1));

        assertThat(jdbc.queryForObject("SELECT status FROM account_item WHERE id = ?", String.class, item))
                .isEqualTo("SETTLED");
        assertThat(count("SELECT COUNT(*) FROM payment WHERE method = 'RECON_FILE' AND partner_id = ?", partner))
                .isEqualTo(1L);
        assertThat(count("SELECT COUNT(*) FROM payment p JOIN reconciliation_file f ON f.id = p.reconciliation_file_id "
                + "WHERE p.partner_id = ?", partner)).isEqualTo(1L);
    }

    @Test
    void uploadWithoutIdempotencyKeyIsRejected() throws Exception {
        String token = register(internal(sub(), Set.of("payment:record"), UUID.randomUUID()));

        mvc.perform(multipart(API + "/reconciliation-files")
                        .file(new MockMultipartFile("file", "recon.csv", "text/csv", "order_no,amount\n".getBytes()))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }
}
