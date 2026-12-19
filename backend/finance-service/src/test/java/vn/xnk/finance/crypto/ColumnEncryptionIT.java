package vn.xnk.finance.crypto;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.xnk.common.crypto.ColumnEncryptionService;
import vn.xnk.common.crypto.CryptoKeyStore;
import vn.xnk.common.crypto.FieldCipher;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.finance.support.FinanceIntegrationTest;

/** Mã hóa cột tiền của finance: bản rõ cũ được backfill, xoay khóa giữ dữ liệu đọc được. */
class ColumnEncryptionIT extends FinanceIntegrationTest {

    @Autowired
    private ColumnEncryptionService columns;

    @Autowired
    private CryptoKeyStore keys;

    @Test
    void legacyPlaintextIsEncryptedInPlaceAndStillReadsBack() {
        LocalDate today = LocalDate.now(BusinessDates.ZONE);
        UUID item = insertAccountItem("AR", UUID.randomUUID(), UUID.randomUUID(), null, "USD", "400.00", "400.00",
                today, null, "OPEN");
        // Mô phỏng dữ liệu cũ: số tiền còn là bản rõ trong cột.
        jdbc.update("UPDATE account_item SET outstanding_amount = '400.0000' WHERE id = ?", item);

        columns.reencryptAll();

        String raw = rawOutstanding(item);
        assertThat(raw).startsWith(FieldCipher.PREFIX);
        assertThat(dec(raw)).isEqualByComparingTo("400.0000");
    }

    @Test
    void rotationKeepsOldRowsReadableAndMovesThemToTheNewVersion() {
        LocalDate today = LocalDate.now(BusinessDates.ZONE);
        UUID item = insertAccountItem("AR", UUID.randomUUID(), UUID.randomUUID(), null, "USD", "250.00", "250.00",
                today, null, "OPEN");
        int before = keys.activeVersion();

        int after = keys.rotate();
        assertThat(after).isGreaterThan(before);
        assertThat(dec(rawOutstanding(item))).isEqualByComparingTo("250.0000");

        columns.reencryptAll();

        assertThat(FieldCipher.keyVersionOf(rawOutstanding(item))).isEqualTo(after);
        assertThat(dec(rawOutstanding(item))).isEqualByComparingTo("250.0000");
    }

    @Test
    void statusReportsEncryptedAndPlaintextRowsPerColumn() {
        LocalDate today = LocalDate.now(BusinessDates.ZONE);
        UUID item = insertAccountItem("AR", UUID.randomUUID(), UUID.randomUUID(), null, "USD", "10.00", "10.00",
                today, null, "OPEN");
        jdbc.update("UPDATE account_item SET outstanding_amount = '10.0000' WHERE id = ?", item);

        ColumnEncryptionService.FieldStatus status = columns.statuses().stream()
                .filter(s -> s.table().equals("account_item") && s.column().equals("outstanding_amount"))
                .findFirst().orElseThrow();

        assertThat(status.plaintext()).isGreaterThanOrEqualTo(1L);
        assertThat(status.encrypted() + status.plaintext()).isEqualTo(status.withValue());
    }

    private String rawOutstanding(UUID item) {
        return jdbc.queryForObject("SELECT outstanding_amount FROM account_item WHERE id = ?", String.class, item);
    }
}
