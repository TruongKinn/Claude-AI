package vn.xnk.logistics.scan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.testsupport.InfraContainers;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * R19, FR-014: ClamAV thật (clamd INSTREAM). EICAR nằm trong tệp PDF để vượt kiểm tra magic bytes.
 * Phần tải lên qua MinIO chỉ chạy khi bật profile {@code -Pminio-it}, vì MinIO không tải được trên máy này.
 */
class ScanFlowIT extends LogisticsIntegrationTest {

    static final String EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
    private static final Set<String> SUBMITTER =
            Set.of("document:read", "document:create", "document:update", "document:submit");

    @Autowired
    private ClamAvClient clamAv;

    @Autowired
    private ScanService scanService;

    @Autowired
    private vn.xnk.logistics.storage.ObjectStorageClient storage;

    @DynamicPropertySource
    static void clamav(DynamicPropertyRegistry registry) {
        GenericContainer<?> clamd = InfraContainers.clamav();
        registry.add("xnk.malware-scan.clamav.host", clamd::getHost);
        registry.add("xnk.malware-scan.clamav.port", () -> clamd.getMappedPort(3310));
    }

    @BeforeEach
    void awaitClamd() throws InterruptedException {
        long deadline = System.nanoTime() + Duration.ofMinutes(4).toNanos();
        while (!clamAv.ping()) {
            if (System.nanoTime() > deadline) {
                throw new IllegalStateException("clamd chưa sẵn sàng sau 4 phút");
            }
            Thread.sleep(2000);
        }
    }

    /** Chữ ký EICAR của ClamAV khớp khi cả tệp là chuỗi EICAR; nhúng trong PDF thì không khớp nên dùng nguyên chuỗi. */
    @Test
    void eicarTestFileIsReportedInfected() {
        ScanResult result = clamAv.scan(pdf(EICAR));
        assertThat(result.infected()).isTrue();
        assertThat(result.signature()).containsIgnoringCase("eicar");
    }

    @Test
    void cleanPdfIsReportedClean() {
        assertThat(clamAv.scan(pdf("%PDF-1.4\n%%EOF\n")).infected()).isFalse();
    }

    @Test
    void submitIsAllowedOnlyWhenEveryFileOfTheCurrentVersionIsClean() throws Exception {
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        AccessContext submitter = internal(sub(), SUBMITTER, branch);
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "DRAFT",
                submitter.userId(), null);
        insertFile(doc, 1, "CLEAN", submitter.userId());
        UUID infected = insertFile(doc, 1, "INFECTED", submitter.userId());
        String token = register(submitter);

        mvc.perform(post(API + "/documents/{id}/submit", doc)
                        .header("Authorization", "Bearer " + token)
                        .header("If-Match", "\"0\"")
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        jdbc.update("UPDATE document_file SET scan_status = 'CLEAN' WHERE id = ?", infected);
        mvc.perform(post(API + "/documents/{id}/submit", doc)
                        .header("Authorization", "Bearer " + token)
                        .header("If-Match", "\"0\"")
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUBMITTED"));
    }

    @Test
    void uploadedEicarPdfBecomesInfectedAndIsQuarantined() throws Exception {
        Assumptions.assumeTrue(Boolean.getBoolean("xnk.it.minio"),
                "Cần MinIO: chạy với -Pminio-it. Bỏ qua khi không có MinIO.");
        UUID branch = insertBranch();
        UUID partner = UUID.randomUUID();
        AccessContext submitter = internal(sub(), SUBMITTER, branch);
        UUID doc = insertDocument(insertRefOrder(partner, branch, "USD"), partner, branch, "DRAFT",
                submitter.userId(), null);
        // Tải lên qua API: chuỗi EICAR thuần không vượt kiểm tra magic bytes nên bị 415 (đúng FileValidator).
        mvc.perform(multipart(API + "/documents/{id}/files", doc)
                        .file(new MockMultipartFile("file", "eicar.txt", "text/plain", pdf(EICAR)))
                        .header("Authorization", "Bearer " + register(submitter)))
                .andExpect(status().isUnsupportedMediaType());

        // Tệp đã nằm ở khu vực tạm (PENDING) với nội dung EICAR: quét thật qua MinIO và ClamAV.
        UUID file = UUID.randomUUID();
        String pendingKey = "pending/" + file;
        storage.put(pendingKey, pdf(EICAR), "application/pdf");
        jdbc.update("INSERT INTO document_file (id, document_id, version, file_name, object_key, sha256, size_bytes, "
                + "content_type, scan_status, uploaded_by) VALUES (?, ?, 1, 'eicar.pdf', ?, ?, ?, 'application/pdf', "
                + "'PENDING', ?)", file, doc, pendingKey, "0".repeat(64), EICAR.length(), submitter.userId());

        scanService.scanPending();

        String scan = jdbc.queryForObject("SELECT scan_status FROM document_file WHERE id = ?", String.class, file);
        String key = jdbc.queryForObject("SELECT object_key FROM document_file WHERE id = ?", String.class, file);
        assertThat(scan).isEqualTo("INFECTED");
        assertThat(key).startsWith("quarantine/");
    }

    private static byte[] pdf(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }
}
