package vn.xnk.master.tax;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import vn.xnk.master.support.MasterIntegrationTest;

/**
 * Ràng buộc loại trừ trên khoảng ngày của biểu thuế (R14, data-model.md mục 1): hai khoảng cùng mã HS và cùng loại
 * thuế không được chồng lấn. Khoảng liền kề và khác loại thuế vẫn hợp lệ. Hai đầu khoảng đều bao gồm.
 */
class TaxRateOverlapIT extends MasterIntegrationTest {

    @Test
    void exclusionConstraintRejectsOverlappingRangesForTheSameHsCodeAndType() {
        String hs = insertHsCode("HS" + suffix());

        insertRate(hs, "IMPORT_DUTY", "0.05", LocalDate.of(2025, 1, 1), LocalDate.of(2025, 12, 31));

        // Chồng lấn đúng một ngày biên (31/12/2025).
        assertThatThrownBy(() -> insertRate(hs, "IMPORT_DUTY", "0.07", LocalDate.of(2025, 12, 31), null))
                .isInstanceOf(DataIntegrityViolationException.class);
        // Khoảng mở bên phải chồng lên khoảng đã đóng.
        assertThatThrownBy(() -> insertRate(hs, "IMPORT_DUTY", "0.07", LocalDate.of(2025, 6, 1), null))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void adjacentRangesAndOtherTaxTypesAreAccepted() {
        String hs = insertHsCode("HS" + suffix());

        insertRate(hs, "IMPORT_DUTY", "0.05", LocalDate.of(2025, 1, 1), LocalDate.of(2025, 12, 31));
        // Liền kề: bắt đầu ngày kế tiếp, không chồng lấn.
        insertRate(hs, "IMPORT_DUTY", "0.06", LocalDate.of(2026, 1, 1), null);
        // Cùng mã HS nhưng khác loại thuế: không xung đột.
        insertRate(hs, "VAT", "0.10", LocalDate.of(2025, 1, 1), null);

        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM tax_rate WHERE hs_code = ?", Long.class, hs);
        org.assertj.core.api.Assertions.assertThat(count).isEqualTo(3L);
    }

    @Test
    void differentHsCodesDoNotConflict() {
        String hsA = insertHsCode("HA" + suffix());
        String hsB = insertHsCode("HB" + suffix());

        insertRate(hsA, "VAT", "0.10", LocalDate.of(2025, 1, 1), null);
        insertRate(hsB, "VAT", "0.08", LocalDate.of(2025, 1, 1), null);
    }

    private void insertRate(String hsCode, String taxType, String rate, LocalDate from, LocalDate to) {
        jdbc.update("INSERT INTO tax_rate (id, hs_code, tax_type, rate, effective_from, effective_to) "
                + "VALUES (?, ?, ?, ?, ?, ?)", UUID.randomUUID(), hsCode, taxType, new java.math.BigDecimal(rate),
                from, to);
    }
}
