package vn.xnk.trade.importer;

import static org.assertj.core.api.Assertions.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.security.AccessContext;
import vn.xnk.trade.support.TradeIntegrationTest;

/**
 * Nền cho test nhập đơn hàng: dựng hợp đồng, sản phẩm và tệp XLSX bằng Apache POI, gọi API qua MockMvc và chờ job
 * kết thúc. Mỗi dòng dữ liệu có cột: số hợp đồng, ngày đơn ({@code yyyy-MM-dd}), SKU, số lượng, đơn giá.
 */
abstract class OrderImportIntegrationTest extends TradeIntegrationTest {

    static final String XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    @Autowired
    protected OrderImportService imports;

    protected record Fixture(AccessContext ctx, String token, UUID branch, UUID contract, String contractNo,
            String sku) {
    }

    /**
     * Relay outbox tắt trong test, nên các sự kiện order.created do nhập hàng loạt để lại sẽ chặn relay của test khác
     * (relay lấy theo thứ tự seq, mỗi lượt 100 dòng). Đánh dấu đã gửi sau mỗi test để không ảnh hưởng test sau.
     */
    @AfterEach
    void markImportEventsPublished() {
        jdbc.update("UPDATE outbox_event SET published_at = now() WHERE published_at IS NULL");
    }

    protected Fixture fixture() {
        UUID branch = insertBranch();
        UUID partner = insertPartner();
        UUID product = insertProduct();
        UUID contract = insertContract(partner, branch, "USD", "APPROVED", null);
        String contractNo = jdbc.queryForObject("SELECT no FROM contract WHERE id = ?", String.class, contract);
        String sku = jdbc.queryForObject("SELECT sku FROM ref_product WHERE id = ?", String.class, product);
        AccessContext ctx = internalContext("NV_KINH_DOANH", Set.of(branch), Set.of("USD"), Map.of());
        return new Fixture(ctx, register(ctx), branch, contract, contractNo, sku);
    }

    /** Dòng hợp lệ: đơn một dòng hàng, ngày hôm nay, số lượng 2, đơn giá 10. */
    protected static String[] validRow(Fixture f) {
        return new String[] {f.contractNo(), today().toString(), f.sku(), "2", "10.00"};
    }

    /** Dòng lỗi, luân phiên bốn loại lỗi: hợp đồng lạ, SKU lạ, số lượng âm, ngày sai. */
    protected static String[] badRow(Fixture f, int kind) {
        return switch (kind % 4) {
            case 0 -> new String[] {"HD-KHONG-CO", today().toString(), f.sku(), "2", "10.00"};
            case 1 -> new String[] {f.contractNo(), today().toString(), "SKU-KHONG-CO", "2", "10.00"};
            case 2 -> new String[] {f.contractNo(), today().toString(), f.sku(), "-1", "10.00"};
            default -> new String[] {f.contractNo(), "31/02/2026", f.sku(), "2", "10.00"};
        };
    }

    /** Tệp XLSX gồm dòng tiêu đề và các dòng dữ liệu đã cho. */
    protected static byte[] workbook(List<String[]> dataRows) {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("orders");
            String[] header = {"contractNo", "orderDate", "sku", "quantity", "unitPrice"};
            writeRow(sheet.createRow(0), header);
            int next = 1;
            for (String[] values : dataRows) {
                writeRow(sheet.createRow(next++), values);
            }
            wb.write(out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
    }

    /** {@code total} dòng dữ liệu; dòng có chỉ số {@code i} (từ 0) lỗi khi {@code i % badEvery == badEvery - 1}. */
    protected static byte[] mixedWorkbook(Fixture f, int total, int badEvery) {
        List<String[]> rows = new ArrayList<>(total);
        int bad = 0;
        for (int i = 0; i < total; i++) {
            rows.add(i % badEvery == badEvery - 1 ? badRow(f, bad++) : validRow(f));
        }
        return workbook(rows);
    }

    /** Excel row number (từ 1, dòng tiêu đề là 1) của dòng dữ liệu có chỉ số {@code i}. */
    protected static int excelRowOf(int dataIndex) {
        return dataIndex + 2;
    }

    protected MvcResult upload(String token, byte[] bytes, String key) throws Exception {
        return mvc.perform(multipart(API + "/order-imports")
                        .file(new MockMultipartFile("file", "orders.xlsx", XLSX_MIME, bytes))
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", key))
                .andReturn();
    }

    protected MvcResult getJob(String token, String jobId) throws Exception {
        return mvc.perform(get(API + "/order-imports/" + jobId).header("Authorization", "Bearer " + token))
                .andReturn();
    }

    /** Chờ job đạt DONE hoặc FAILED, trả về thân JSON của lần đọc cuối. */
    protected JsonNode awaitFinished(String token, String jobId, Duration timeout) throws Exception {
        long deadline = System.nanoTime() + timeout.toNanos();
        String status = "";
        while (System.nanoTime() < deadline) {
            JsonNode body = JSON.readTree(getJob(token, jobId).getResponse().getContentAsString());
            status = body.path("status").asString();
            if ("DONE".equals(status) || "FAILED".equals(status)) {
                return body;
            }
            Thread.sleep(200);
        }
        fail("Job " + jobId + " chưa kết thúc sau " + timeout + ", trạng thái cuối: " + status);
        return null;
    }

    protected String statusOf(UUID jobId) {
        return jdbc.queryForObject("SELECT status FROM order_import_job WHERE id = ?", String.class, jobId);
    }

    protected static String idOf(MvcResult result) throws Exception {
        return JSON.readTree(result.getResponse().getContentAsString()).path("id").asString();
    }

    protected static String key() {
        return UUID.randomUUID().toString();
    }

    protected long ordersFor(UUID contract) {
        return count("SELECT count(*) FROM trade_order WHERE contract_id = ?", contract);
    }

    private static void writeRow(Row row, String[] values) {
        for (int c = 0; c < values.length; c++) {
            row.createCell(c).setCellValue(values[c]);
        }
    }
}
