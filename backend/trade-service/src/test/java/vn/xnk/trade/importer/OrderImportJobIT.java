package vn.xnk.trade.importer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.reset;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import vn.xnk.trade.order.OrderService;

/**
 * T185 (US7, FR-009, R21): nhập 5.000 dòng với khoảng 50 dòng lỗi phải xong dưới 5 phút; dừng giữa chừng rồi chạy
 * lại thì tiếp tục từ điểm dừng và không tạo đơn trùng.
 */
class OrderImportJobIT extends OrderImportIntegrationTest {

    static final int ROWS = 5000;
    static final int BAD_EVERY = 100;   // 50 dòng lỗi trong 5.000 dòng
    static final int CRASH_AT_CREATE = 2001;

    @MockitoSpyBean
    OrderService orders;

    @AfterEach
    void restoreOrders() {
        reset(orders);
    }

    @Test
    void fiveThousandRowsWithFiftyBadRowsFinishUnderFiveMinutes() throws Exception {
        Fixture f = fixture();
        byte[] file = mixedWorkbook(f, ROWS, BAD_EVERY);

        long started = System.nanoTime();
        MvcResult accepted = upload(f.token(), file, key());
        assertThat(accepted.getResponse().getStatus()).isEqualTo(202);
        String jobId = idOf(accepted);
        JsonNode job = awaitFinished(f.token(), jobId, Duration.ofMinutes(5));
        Duration elapsed = Duration.ofNanos(System.nanoTime() - started);

        assertThat(job.path("status").asString()).isEqualTo("DONE");
        assertThat(elapsed).isLessThan(Duration.ofMinutes(5));
        assertThat(job.path("totalRows").asInt()).isEqualTo(ROWS);
        assertThat(job.path("okRows").asInt()).isEqualTo(ROWS - ROWS / BAD_EVERY);
        assertThat(job.path("errorRows").asInt()).isEqualTo(ROWS / BAD_EVERY);
        assertThat(ordersFor(f.contract())).isEqualTo(ROWS - ROWS / BAD_EVERY);
        assertThat(errorRowNumbers(f.token(), jobId)).containsExactlyElementsOf(expectedBadRows());
    }

    @Test
    void stoppedJobResumesFromCheckpointWithoutDuplicates() throws Exception {
        Fixture f = fixture();
        byte[] file = mixedWorkbook(f, ROWS, BAD_EVERY);
        UUID jobId = imports.register(f.ctx().keycloakSub(), file, "orders.xlsx").jobId();

        // Mô phỏng dừng đột ngột: lần gọi tạo đơn thứ 2001 ném lỗi (không bị BatchSupport nuốt), sau khi 2000 đơn đã
        // commit và checkpoint đã lưu.
        AtomicInteger creates = new AtomicInteger();
        doAnswer(inv -> {
            if (creates.incrementAndGet() == CRASH_AT_CREATE) {
                throw new SimulatedStop();
            }
            return inv.callRealMethod();
        }).when(orders).create(any(), any(), any());

        assertThatThrownBy(() -> imports.process(jobId)).isInstanceOf(SimulatedStop.class);

        assertThat(statusOf(jobId)).isEqualTo("RUNNING");
        assertThat(ordersFor(f.contract())).isEqualTo(CRASH_AT_CREATE - 1);
        Integer checkpoint = jdbc.queryForObject(
                "SELECT next_index FROM batch_checkpoint WHERE job_name = 'order-import' AND run_key = ?",
                Integer.class, jobId.toString().replace("-", ""));
        assertThat(checkpoint).isNotNull().isPositive();

        // Chạy lại: tiếp tục từ điểm dừng.
        reset(orders);
        imports.process(jobId);

        assertThat(statusOf(jobId)).isEqualTo("DONE");
        assertThat(ordersFor(f.contract())).isEqualTo(ROWS - ROWS / BAD_EVERY);
        assertThat(count("SELECT count(DISTINCT no) FROM trade_order WHERE contract_id = ?", f.contract()))
                .isEqualTo(ROWS - ROWS / BAD_EVERY);
        assertThat(count("SELECT count(*) FROM order_import_error WHERE job_id = ?", jobId))
                .isEqualTo(ROWS / BAD_EVERY);
    }

    private List<Integer> errorRowNumbers(String token, String jobId) throws Exception {
        MvcResult result = mvc.perform(get(API + "/order-imports/" + jobId + "/errors")
                        .param("size", "200")
                        .header("Authorization", "Bearer " + token))
                .andReturn();
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        JsonNode items = JSON.readTree(result.getResponse().getContentAsString()).path("items");
        List<Integer> rows = new ArrayList<>();
        items.forEach(item -> rows.add(item.path("rowNo").asInt()));
        return rows;
    }

    private static List<Integer> expectedBadRows() {
        return IntStream.range(0, ROWS)
                .filter(i -> i % BAD_EVERY == BAD_EVERY - 1)
                .mapToObj(OrderImportIntegrationTest::excelRowOf)
                .toList();
    }

    /** Lỗi giả lập việc dừng service giữa lúc nhập. Là Error nên BatchSupport không bắt. */
    static final class SimulatedStop extends Error {
        private static final long serialVersionUID = 1L;

        SimulatedStop() {
            super("dừng giả lập");
        }
    }
}
