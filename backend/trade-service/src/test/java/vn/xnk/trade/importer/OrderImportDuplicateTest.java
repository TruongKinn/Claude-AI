package vn.xnk.trade.importer;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

/**
 * T186 (US7, FR-009, R9): nhập cùng một tệp hai lần không tạo đơn trùng. Lần hai trả đúng job cũ (khóa duy nhất theo
 * băm sha256 của tệp), và chạy lại job không sinh thêm đơn nào (đơn của từng dòng có mã xác định theo sha256 và số dòng).
 */
class OrderImportDuplicateTest extends OrderImportIntegrationTest {

    @Test
    void importingTheSameFileTwiceCreatesNoDuplicateOrders() throws Exception {
        Fixture f = fixture();
        byte[] file = mixedWorkbook(f, 300, 100);   // 300 dòng, 3 dòng lỗi

        MvcResult first = upload(f.token(), file, key());
        assertThat(first.getResponse().getStatus()).isEqualTo(202);
        String jobId = idOf(first);
        awaitFinished(f.token(), jobId, Duration.ofMinutes(2));
        long ordersAfterFirst = ordersFor(f.contract());
        assertThat(ordersAfterFirst).isEqualTo(297);

        MvcResult second = upload(f.token(), file, key());
        assertThat(second.getResponse().getStatus()).isEqualTo(200);
        assertThat(idOf(second)).isEqualTo(jobId);
        awaitFinished(f.token(), jobId, Duration.ofMinutes(2));
        assertThat(ordersFor(f.contract())).isEqualTo(ordersAfterFirst);

        // Chạy lại job trực tiếp cũng không tạo đơn mới và không ghi lỗi trùng.
        imports.process(UUID.fromString(jobId));
        assertThat(ordersFor(f.contract())).isEqualTo(ordersAfterFirst);
        assertThat(count("SELECT count(*) FROM order_import_error WHERE job_id = ?", UUID.fromString(jobId)))
                .isEqualTo(3);
        assertThat(count("SELECT count(*) FROM order_import_job WHERE file_sha256 IN "
                + "(SELECT file_sha256 FROM order_import_job WHERE id = ?)", UUID.fromString(jobId)))
                .isEqualTo(1);
    }
}
