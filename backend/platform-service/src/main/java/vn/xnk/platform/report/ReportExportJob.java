package vn.xnk.platform.report;

import io.minio.BucketExistsArgs;
import io.minio.MakeBucketArgs;
import io.minio.MinioClient;
import io.minio.UploadObjectArgs;
import jakarta.persistence.criteria.Predicate;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.platform.search.SearchDocument;
import vn.xnk.platform.search.SearchDocumentRepository;

/**
 * Xuất báo cáo lớn ra XLSX theo luồng (FR-028). Dữ liệu đọc theo trang và ghi qua cửa sổ {@link SXSSFWorkbook}, nên bộ
 * nhớ không tăng theo số dòng. Tệp tạm được đưa lên MinIO rồi xóa. Phạm vi lấy từ lúc yêu cầu, không đọc lại.
 */
@Component
public class ReportExportJob {

    static final int WINDOW = 500;
    static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private static final Set<String> SUPPORTED = Set.of("ORDERS", "DOCUMENTS");
    private static final Logger log = LoggerFactory.getLogger(ReportExportJob.class);

    private final ReportJobRepository jobs;
    private final SearchDocumentRepository documents;
    private final MinioClient minio;
    private final String bucket;

    public ReportExportJob(ReportJobRepository jobs, SearchDocumentRepository documents, MinioClient minio,
            @Value("${xnk.storage.minio.bucket-reports}") String bucket) {
        this.jobs = jobs;
        this.documents = documents;
        this.minio = minio;
        this.bucket = bucket;
    }

    /** Loại báo cáo có nguồn dữ liệu trong platform. Các loại còn lại cần dữ liệu của service khác. */
    public static boolean supports(String type) {
        return SUPPORTED.contains(type);
    }

    public void run(UUID jobId, AccessContext ctx, String type, Map<String, Object> params) {
        ReportJob job = jobs.findById(jobId).orElseThrow();
        job.start();
        jobs.save(job);
        Path file = null;
        try {
            file = Files.createTempFile("xnk-report-", ".xlsx");
            writeWorkbook(file, ctx, type, params);
            String key = "reports/" + jobId + ".xlsx";
            ensureBucket();
            minio.uploadObject(UploadObjectArgs.builder().bucket(bucket).object(key)
                    .filename(file.toString()).contentType(XLSX).build());
            job.complete(key, Instant.now());
        } catch (Exception ex) {
            log.warn("Báo cáo {} thất bại: {}", jobId, ex.getMessage());
            String message = ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage();
            job.fail(message.length() > 900 ? message.substring(0, 900) : message, Instant.now());
        } finally {
            deleteQuietly(file);
            jobs.save(job);
        }
    }

    private void writeWorkbook(Path file, AccessContext ctx, String type, Map<String, Object> params)
            throws Exception {
        Specification<SearchDocument> spec = ScopeSpecifications.<SearchDocument>of(ctx)
                .and(docTypeSpec("ORDERS".equals(type) ? "order" : "document"))
                .and(paramSpec(params == null ? Map.of() : params));
        try (SXSSFWorkbook workbook = new SXSSFWorkbook(WINDOW);
                OutputStream out = Files.newOutputStream(file)) {
            Sheet sheet = workbook.createSheet(type);
            String[] headers = {"Mã", "Số chứng từ", "Tiêu đề", "Trạng thái", "Chi nhánh", "Đối tác", "Đồng tiền",
                "Cập nhật"};
            Row header = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
            }
            int rowIndex = 1;
            int page = 0;
            Page<SearchDocument> chunk;
            do {
                chunk = documents.findAll(spec, PageRequest.of(page++, WINDOW, Sort.by("id")));
                for (SearchDocument d : chunk.getContent()) {
                    Row row = sheet.createRow(rowIndex++);
                    row.createCell(0).setCellValue(d.getId().toString());
                    row.createCell(1).setCellValue(nullToEmpty(d.getNo()));
                    row.createCell(2).setCellValue(nullToEmpty(d.getTitle()));
                    row.createCell(3).setCellValue(nullToEmpty(d.getStatus()));
                    row.createCell(4).setCellValue(d.getBranchId() == null ? "" : d.getBranchId().toString());
                    row.createCell(5).setCellValue(d.getPartnerId() == null ? "" : d.getPartnerId().toString());
                    row.createCell(6).setCellValue(nullToEmpty(d.getCurrency()));
                    row.createCell(7).setCellValue(d.getUpdatedAt().toString());
                }
            } while (chunk.hasNext());
            workbook.write(out);
            workbook.dispose();
        }
    }

    private void ensureBucket() throws Exception {
        if (!minio.bucketExists(BucketExistsArgs.builder().bucket(bucket).build())) {
            minio.makeBucket(MakeBucketArgs.builder().bucket(bucket).build());
        }
    }

    private static Specification<SearchDocument> docTypeSpec(String docType) {
        return (root, query, cb) -> cb.equal(root.get("docType"), docType);
    }

    /** Thu hẹp thêm theo bộ lọc người dùng (chỉ thu hẹp, không bao giờ mở rộng phạm vi). */
    private static Specification<SearchDocument> paramSpec(Map<String, Object> params) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            Object branch = params.get("branchId");
            if (branch != null && !branch.toString().isBlank()) {
                predicates.add(cb.equal(root.get("branchId"), UUID.fromString(branch.toString())));
            }
            Object partner = params.get("partnerId");
            if (partner != null && !partner.toString().isBlank()) {
                predicates.add(cb.equal(root.get("partnerId"), UUID.fromString(partner.toString())));
            }
            Object currency = params.get("currency");
            if (currency != null && !currency.toString().isBlank()) {
                predicates.add(cb.equal(root.get("currency"), currency.toString()));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    private static void deleteQuietly(Path file) {
        if (file == null) {
            return;
        }
        try {
            Files.deleteIfExists(file);
        } catch (java.io.IOException ex) {
            log.warn("Không xóa được tệp tạm {}", file);
        }
    }
}
