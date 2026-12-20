package vn.xnk.trade.importer;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import vn.xnk.common.batch.BatchSupport;
import vn.xnk.common.batch.BatchSupport.BatchReport;
import vn.xnk.common.batch.BatchSupport.RecordError;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextCache;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.trade.importer.OrderImportRowReader.RawRow;
import vn.xnk.trade.order.OrderDtos.OrderLineWrite;
import vn.xnk.trade.order.OrderDtos.OrderWrite;
import vn.xnk.trade.order.OrderService;
import vn.xnk.trade.order.TradeOrderRepository;

/**
 * Nhập đơn hàng loạt từ XLSX (FR-009, R21). Mỗi dòng hợp lệ thành một đơn một dòng hàng qua {@link OrderService}, nên
 * vẫn tuân theo phạm vi, trạng thái hợp đồng và kiểm toán như khi tạo tay. Dòng lỗi bị bỏ qua và ghi vào
 * {@code order_import_error}.
 *
 * <p>Chạy lại không tạo trùng theo hai lớp: đơn của mỗi dòng có mã UUID xác định từ (sha256 của tệp, số dòng), và
 * {@code order_import_error} có khóa duy nhất (job, dòng). Điểm dừng nằm trong {@code batch_checkpoint}; khóa ShedLock
 * theo job đảm bảo một job chỉ chạy ở một instance tại một thời điểm.
 */
@Service
public class OrderImportService {

    private static final Logger log = LoggerFactory.getLogger(OrderImportService.class);

    static final String JOB = "order-import";
    static final Duration LOCK_AT_MOST = Duration.ofMinutes(30);
    static final long MAX_FILE_BYTES = 20L * 1024 * 1024;
    private static final String XLSX_SUFFIX = ".xlsx";

    /** {@code created} = false khi tệp đã từng được nhập: trả về job cũ. */
    public record Registration(UUID jobId, boolean created) {
    }

    public record JobView(UUID id, String status, int totalRows, int okRows, int errorRows, Instant createdAt,
            Instant finishedAt) {
    }

    public record ErrorView(int rowNo, String field, String message) {
    }

    private final JdbcTemplate jdbc;
    private final OrderService orders;
    private final TradeOrderRepository orderRows;
    private final AccessContextCache contexts;
    private final BatchSupport batch;
    private final TransactionTemplate tx;
    private final ExecutorService executor;
    private final OrderImportRowReader reader;
    private final Path storageDir;

    public OrderImportService(JdbcTemplate jdbc, OrderService orders, TradeOrderRepository orderRows,
            AccessContextCache contexts, BatchSupport batch, TransactionTemplate tx, ExecutorService orderImportExecutor,
            OrderImportRowReader reader,
            @Value("${xnk.order-import.storage-dir:${java.io.tmpdir}/xnk-order-import}") String storageDir) {
        this.jdbc = jdbc;
        this.orders = orders;
        this.orderRows = orderRows;
        this.contexts = contexts;
        this.batch = batch;
        this.tx = tx;
        this.executor = orderImportExecutor;
        this.reader = reader;
        this.storageDir = Path.of(storageDir);
    }

    /**
     * Ghi nhận tệp và tạo job ở trạng thái QUEUED, chưa xử lý. Nếu tệp (theo sha256) đã có job thì trả job đó.
     */
    public Registration register(String requestedBy, byte[] content, String fileName) {
        requireXlsx(content, fileName);
        String sha = sha256Hex(content);
        Optional<UUID> existing = findBySha(sha);
        if (existing.isPresent()) {
            return new Registration(existing.get(), false);
        }
        storeFile(sha, content);
        UUID id = Ids.newUuidV7();
        int inserted = jdbc.update("""
                INSERT INTO order_import_job (id, requested_by, file_sha256, file_name, file_object_key, file_size, status)
                VALUES (?, ?, ?, ?, ?, ?, 'QUEUED')
                ON CONFLICT (file_sha256) DO NOTHING
                """, id, requestedBy, sha, truncate(fileName, 255), objectKey(sha), content.length);
        if (inserted == 1) {
            return new Registration(id, true);
        }
        return new Registration(findBySha(sha).orElseThrow(), false);
    }

    /** Ghi nhận rồi đưa job vào hàng đợi nền nếu chưa DONE. */
    public Registration submit(String requestedBy, byte[] content, String fileName) {
        Registration registration = register(requestedBy, content, fileName);
        if (!"DONE".equals(statusOf(registration.jobId()))) {
            enqueue(registration.jobId());
        }
        return registration;
    }

    /**
     * Chạy hoặc chạy tiếp job từ điểm dừng, đồng bộ. Nếu instance khác đang giữ khóa của job thì không làm gì.
     */
    public void process(UUID jobId) {
        batch.runExclusively(JOB + ":" + jobId, LOCK_AT_MOST, () -> execute(jobId));
    }

    /** Job còn dở khi service dừng (QUEUED hoặc RUNNING) được đưa lại vào hàng đợi và chạy tiếp từ điểm dừng. */
    @EventListener(ApplicationReadyEvent.class)
    public void resumeUnfinishedJobs() {
        jdbc.queryForList("SELECT id FROM order_import_job WHERE status IN ('QUEUED', 'RUNNING')", UUID.class)
                .forEach(this::enqueue);
    }

    public JobView get(String requestedBy, UUID id) {
        List<JobView> rows = jdbc.query(VIEW_SQL + " WHERE id = ? AND requested_by = ?", OrderImportService::view,
                id, requestedBy);
        if (rows.isEmpty()) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy job nhập đơn hàng");
        }
        return rows.get(0);
    }

    public CursorPage<JobView> list(String requestedBy, int limit, String cursor) {
        List<JobView> fetched;
        if (cursor == null) {
            fetched = jdbc.query(VIEW_SQL + " WHERE requested_by = ? ORDER BY created_at DESC, id DESC LIMIT ?",
                    OrderImportService::view, requestedBy, limit + 1);
        } else {
            CursorCodec.Position position = CursorCodec.decode(cursor);
            OffsetDateTime before = OffsetDateTime.ofInstant(parseInstant(position.sortValue()), ZoneOffset.UTC);
            fetched = jdbc.query(VIEW_SQL + " WHERE requested_by = ? AND (created_at, id) < (?, ?)"
                    + " ORDER BY created_at DESC, id DESC LIMIT ?",
                    OrderImportService::view, requestedBy, before, position.id(), limit + 1);
        }
        return CursorPage.of(fetched, limit, job -> CursorCodec.encode(job.createdAt().toString(), job.id()));
    }

    public OffsetPage<ErrorView> errors(String requestedBy, UUID id, int page, int size) {
        get(requestedBy, id);
        if (page < 0 || size < 1 || size > 200) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "page phải >= 0 và size trong khoảng 1 đến 200");
        }
        Long total = jdbc.queryForObject("SELECT count(*) FROM order_import_error WHERE job_id = ?", Long.class, id);
        List<ErrorView> items = jdbc.query("""
                SELECT row_no, field, message FROM order_import_error WHERE job_id = ?
                ORDER BY row_no LIMIT ? OFFSET ?
                """, (rs, n) -> new ErrorView(rs.getInt("row_no"), rs.getString("field"), rs.getString("message")),
                id, size, (long) page * size);
        return new OffsetPage<>(items, page, size, total == null ? 0 : total);
    }

    private void enqueue(UUID jobId) {
        executor.execute(() -> {
            try {
                process(jobId);
            } catch (RuntimeException ex) {
                log.error("Job nhập đơn hàng {} dừng vì lỗi", jobId, ex);
            }
        });
    }

    private void execute(UUID jobId) {
        JobRow job = jdbc.queryForObject(
                "SELECT requested_by, file_sha256, file_object_key, status FROM order_import_job WHERE id = ?",
                (rs, n) -> new JobRow(rs.getString("requested_by"), rs.getString("file_sha256"),
                        rs.getString("file_object_key"), rs.getString("status")), jobId);
        if ("DONE".equals(job.status())) {
            return;
        }
        AccessContext ctx = contexts.get(job.requestedBy());
        List<RawRow> rows;
        try {
            rows = reader.read(Files.readAllBytes(storageDir.resolve(job.objectKey())));
        } catch (IOException | RuntimeException ex) {
            failJob(jobId, "Không đọc được tệp XLSX: " + ex.getClass().getSimpleName());
            return;
        }

        jdbc.update("UPDATE order_import_job SET status = 'RUNNING', total_rows = ? WHERE id = ?", rows.size(), jobId);
        String runKey = runKey(jobId);
        int start = Math.min(resumeFrom(runKey), rows.size());
        checkpoint(runKey, start, "RUNNING");
        BatchReport report = batch.process(JOB, rows, start,
                row -> processRow(ctx, job.sha256(), jobId, row),
                next -> checkpoint(runKey, next, "RUNNING"));
        // Lỗi hệ thống (không phải lỗi dữ liệu) do BatchSupport ghi nhận: ghi thành lỗi của dòng đó để không mất dòng.
        for (RecordError error : report.errors()) {
            recordError(jobId, rows.get(error.index()).rowNo(), null, "Lỗi hệ thống, dòng chưa được nhập: "
                    + error.message());
        }
        checkpoint(runKey, rows.size(), "DONE");
        finishJob(jobId, rows.size());
    }

    private void processRow(AccessContext ctx, String sha, UUID jobId, RawRow row) {
        UUID orderId = orderIdOf(sha, row.rowNo());
        try {
            if (orderRows.existsById(orderId)) {
                return;
            }
            Line line = validate(row);
            OrderWrite write = new OrderWrite(line.contractId(), line.orderDate(),
                    List.of(new OrderLineWrite(line.productId(), line.quantity(), line.unitPrice())), null);
            tx.executeWithoutResult(status -> orders.create(ctx, orderId, write));
        } catch (RowRejected ex) {
            recordError(jobId, row.rowNo(), ex.field, ex.getMessage());
        } catch (ApiException ex) {
            String field = ex.getFieldErrors().isEmpty() ? null : ex.getFieldErrors().get(0).field();
            recordError(jobId, row.rowNo(), field, ex.getMessage());
        }
    }

    private Line validate(RawRow row) {
        String contractNo = required(row.contractNo(), "contractNo");
        List<UUID> contracts = jdbc.queryForList("SELECT id FROM contract WHERE no = ?", UUID.class, contractNo);
        if (contracts.isEmpty()) {
            throw new RowRejected("contractNo", "Không tìm thấy hợp đồng");
        }
        LocalDate orderDate = parseDate(required(row.orderDate(), "orderDate"));
        String sku = required(row.sku(), "sku");
        List<UUID> products = jdbc.queryForList(
                "SELECT id FROM ref_product WHERE sku = ? AND status = 'ACTIVE' ORDER BY id LIMIT 1", UUID.class, sku);
        if (products.isEmpty()) {
            throw new RowRejected("sku", "Sản phẩm không tồn tại hoặc không còn hoạt động");
        }
        BigDecimal quantity = decimal(row.quantity(), "quantity");
        if (quantity.signum() <= 0) {
            throw new RowRejected("quantity", "Số lượng phải lớn hơn 0");
        }
        BigDecimal unitPrice = decimal(row.unitPrice(), "unitPrice");
        if (unitPrice.signum() < 0) {
            throw new RowRejected("unitPrice", "Đơn giá không được âm");
        }
        return new Line(contracts.get(0), orderDate, products.get(0), quantity.toPlainString(),
                unitPrice.toPlainString());
    }

    private static String required(String value, String field) {
        if (value == null || value.isEmpty()) {
            throw new RowRejected(field, "Thiếu giá trị");
        }
        return value;
    }

    private static LocalDate parseDate(String raw) {
        try {
            return LocalDate.parse(raw);
        } catch (DateTimeParseException ex) {
            throw new RowRejected("orderDate", "Ngày đơn phải theo dạng yyyy-MM-dd");
        }
    }

    /** Số thập phân tối đa 15 chữ số nguyên và 4 chữ số thập phân (khớp OrderLineWrite). */
    private static BigDecimal decimal(String raw, String field) {
        BigDecimal value;
        try {
            value = new BigDecimal(raw);
        } catch (NumberFormatException ex) {
            throw new RowRejected(field, "Không phải số hợp lệ");
        }
        if (value.stripTrailingZeros().scale() > 4) {
            throw new RowRejected(field, "Tối đa 4 chữ số thập phân");
        }
        if (value.precision() - value.scale() > 15) {
            throw new RowRejected(field, "Giá trị quá lớn");
        }
        return value;
    }

    private void failJob(UUID jobId, String message) {
        recordError(jobId, 0, null, message);
        jdbc.update("UPDATE order_import_job SET status = 'FAILED', error_rows = 1, finished_at = now() WHERE id = ?",
                jobId);
    }

    private void finishJob(UUID jobId, int totalRows) {
        Long errors = jdbc.queryForObject("SELECT count(*) FROM order_import_error WHERE job_id = ?", Long.class, jobId);
        int errorRows = errors == null ? 0 : errors.intValue();
        jdbc.update("""
                UPDATE order_import_job SET status = 'DONE', total_rows = ?, error_rows = ?, ok_rows = ?,
                    finished_at = now() WHERE id = ?
                """, totalRows, errorRows, totalRows - errorRows, jobId);
    }

    private void recordError(UUID jobId, int rowNo, String field, String message) {
        jdbc.update("""
                INSERT INTO order_import_error (id, job_id, row_no, field, message) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (job_id, row_no) DO NOTHING
                """, Ids.newUuidV7(), jobId, rowNo, field, truncate(message, 1000));
    }

    private int resumeFrom(String runKey) {
        List<Integer> next = jdbc.queryForList(
                "SELECT next_index FROM batch_checkpoint WHERE job_name = ? AND run_key = ? AND status = 'RUNNING'",
                Integer.class, JOB, runKey);
        return next.isEmpty() ? 0 : next.get(0);
    }

    private void checkpoint(String runKey, int next, String status) {
        jdbc.update("""
                INSERT INTO batch_checkpoint (job_name, run_key, next_index, status, updated_at)
                VALUES (?, ?, ?, ?, now())
                ON CONFLICT (job_name, run_key) DO UPDATE SET
                    next_index = EXCLUDED.next_index, status = EXCLUDED.status, updated_at = now()
                """, JOB, runKey, next, status);
    }

    private String statusOf(UUID jobId) {
        return jdbc.queryForObject("SELECT status FROM order_import_job WHERE id = ?", String.class, jobId);
    }

    private Optional<UUID> findBySha(String sha) {
        return jdbc.queryForList("SELECT id FROM order_import_job WHERE file_sha256 = ?", UUID.class, sha)
                .stream().findFirst();
    }

    private void storeFile(String sha, byte[] content) {
        try {
            Files.createDirectories(storageDir);
            Path target = storageDir.resolve(objectKey(sha));
            if (!Files.exists(target)) {
                Files.write(target, content);
            }
        } catch (IOException ex) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Không lưu được tệp nhập");
        }
    }

    private static void requireXlsx(byte[] content, String fileName) {
        if (content.length == 0) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Tệp rỗng");
        }
        if (content.length > MAX_FILE_BYTES) {
            throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE, "Tệp vượt quá 20 MB");
        }
        boolean xlsxName = fileName != null && fileName.toLowerCase().endsWith(XLSX_SUFFIX);
        boolean zipMagic = content.length >= 2 && content[0] == 'P' && content[1] == 'K';
        if (!xlsxName || !zipMagic) {
            throw new ApiException(ErrorCode.UNSUPPORTED_MEDIA_TYPE, "Chỉ nhận tệp XLSX");
        }
    }

    /** Mã đơn ổn định theo (tệp, số dòng): chạy lại cùng tệp sinh đúng mã cũ, nên khóa chính chặn đơn trùng. */
    static UUID orderIdOf(String sha256, int rowNo) {
        return UUID.nameUUIDFromBytes(("order-import:" + sha256 + ":" + rowNo).getBytes(StandardCharsets.UTF_8));
    }

    static String sha256Hex(byte[] content) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static String objectKey(String sha) {
        return sha + XLSX_SUFFIX;
    }

    private static String runKey(UUID jobId) {
        return jobId.toString().replace("-", "");
    }

    private static Instant parseInstant(String raw) {
        try {
            return Instant.parse(raw);
        } catch (DateTimeParseException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Con trỏ phân trang không hợp lệ");
        }
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }

    private static final String VIEW_SQL = """
            SELECT id, status, total_rows, ok_rows, error_rows, created_at, finished_at FROM order_import_job
            """;

    private static JobView view(ResultSet rs, int n) throws SQLException {
        return new JobView(rs.getObject("id", UUID.class), rs.getString("status"), rs.getInt("total_rows"),
                rs.getInt("ok_rows"), rs.getInt("error_rows"), instant(rs.getObject("created_at", OffsetDateTime.class)),
                instant(rs.getObject("finished_at", OffsetDateTime.class)));
    }

    private static Instant instant(OffsetDateTime value) {
        return value == null ? null : value.toInstant();
    }

    private record JobRow(String requestedBy, String sha256, String objectKey, String status) {
    }

    private record Line(UUID contractId, LocalDate orderDate, UUID productId, String quantity, String unitPrice) {
    }

    /** Lỗi dữ liệu của một dòng: bỏ qua dòng và ghi lỗi, không làm hỏng các dòng khác. */
    static final class RowRejected extends RuntimeException {
        private static final long serialVersionUID = 1L;
        final String field;

        RowRejected(String field, String message) {
            super(message);
            this.field = field;
        }
    }
}
