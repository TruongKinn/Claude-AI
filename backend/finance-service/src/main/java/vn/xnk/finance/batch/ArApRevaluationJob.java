package vn.xnk.finance.batch;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import vn.xnk.common.batch.BatchSupport;
import vn.xnk.common.batch.BatchSupport.BatchReport;
import vn.xnk.common.util.Ids;
import vn.xnk.finance.common.FinanceSystem;
import vn.xnk.finance.ledger.AccountItem;
import vn.xnk.finance.ledger.AccountItemRepository;
import vn.xnk.finance.ledger.RevaluationEntry;
import vn.xnk.finance.ledger.RevaluationEntryRepository;
import vn.xnk.finance.rate.ExchangeRate;
import vn.xnk.finance.rate.ExchangeRateRepository;
import vn.xnk.finance.rate.ExchangeRateService;

/**
 * Đánh giá lại công nợ ngoại tệ theo tỷ giá đúng ngày (FR-023, R21). Chạy độc quyền qua khóa ShedLock; điểm dừng lưu trong
 * {@code batch_checkpoint} để chạy tiếp sau khi lỗi. Mỗi khoản một giao dịch riêng, nên lỗi một khoản không làm hỏng
 * các khoản khác. Chạy lại trong cùng ngày không ghi trùng (khóa duy nhất trên revaluation_entry).
 */
@Component
public class ArApRevaluationJob {

    public static final String JOB = "ar-ap-revaluation";
    static final Duration LOCK_AT_MOST = Duration.ofMinutes(30);

    public record RevaluationRun(boolean ran, BatchReport report) {
    }

    private final AccountItemRepository items;
    private final RevaluationEntryRepository entries;
    private final ExchangeRateRepository rateRows;
    private final ExchangeRateService rates;
    private final BatchSupport batch;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    public ArApRevaluationJob(AccountItemRepository items, RevaluationEntryRepository entries,
            ExchangeRateRepository rateRows, ExchangeRateService rates, BatchSupport batch, JdbcTemplate jdbc,
            TransactionTemplate tx) {
        this.items = items;
        this.entries = entries;
        this.rateRows = rateRows;
        this.rates = rates;
        this.batch = batch;
        this.jdbc = jdbc;
        this.tx = tx;
    }

    /** Chạy đánh giá lại cho ngày {@code runDate}. {@code ran = false} nếu một instance khác đang giữ khóa. */
    public RevaluationRun run(LocalDate runDate) {
        AtomicReference<BatchReport> report = new AtomicReference<>();
        boolean ran = batch.runExclusively(JOB, LOCK_AT_MOST, () -> report.set(execute(runDate)));
        return new RevaluationRun(ran, report.get());
    }

    private BatchReport execute(LocalDate runDate) {
        String runKey = runDate.toString();
        List<UUID> ids = items.findRevaluableIds();
        int start = Math.min(resumeFrom(runKey), ids.size());
        checkpoint(runKey, start, "RUNNING");
        BatchReport report = batch.process(JOB, ids, start,
                id -> tx.executeWithoutResult(status -> revalueOne(id, runDate)),
                next -> checkpoint(runKey, next, "RUNNING"));
        checkpoint(runKey, ids.size(), "DONE");
        return report;
    }

    private void revalueOne(UUID itemId, LocalDate runDate) {
        if (entries.existsByRunDateAndAccountItemId(runDate, itemId)) {
            return;
        }
        AccountItem item = items.findById(itemId).orElseThrow(() ->
                new IllegalStateException("Không tìm thấy công nợ " + itemId));
        ExchangeRate newRate = rates.requireRate(item.getCurrency(), runDate);
        ExchangeRate oldRate = rateRows.findById(item.getRateId()).orElseThrow(() ->
                new IllegalStateException("Thiếu tỷ giá gốc của công nợ " + itemId));
        BigDecimal diff = item.getOutstandingAmount()
                .multiply(newRate.getRateToBase().subtract(oldRate.getRateToBase()))
                .setScale(0, RoundingMode.HALF_UP);
        entries.save(new RevaluationEntry(Ids.newUuidV7(), runDate, itemId, oldRate.getId(), newRate.getId(), diff,
                item.getPartnerId(), item.getBranchId(), item.getCurrency()));
        item.revalue(newRate.getId(), FinanceSystem.ACTOR);
    }

    private int resumeFrom(String runKey) {
        List<java.util.Map<String, Object>> rows = jdbc.queryForList(
                "SELECT next_index, status FROM batch_checkpoint WHERE job_name = ? AND run_key = ?", JOB, runKey);
        if (rows.isEmpty() || !"RUNNING".equals(rows.get(0).get("status"))) {
            return 0;
        }
        return ((Number) rows.get(0).get("next_index")).intValue();
    }

    private void checkpoint(String runKey, int next, String status) {
        jdbc.update("INSERT INTO batch_checkpoint (job_name, run_key, next_index, status, updated_at) "
                + "VALUES (?, ?, ?, ?, now()) ON CONFLICT (job_name, run_key) DO UPDATE SET "
                + "next_index = EXCLUDED.next_index, status = EXCLUDED.status, updated_at = now()",
                JOB, runKey, next, status);
    }
}
