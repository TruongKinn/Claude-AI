package vn.xnk.finance.reminder;

import java.time.Duration;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import vn.xnk.common.batch.BatchSupport;
import vn.xnk.common.batch.BatchSupport.BatchReport;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.finance.common.FinanceEventPublisher;
import vn.xnk.finance.ledger.AccountItem;
import vn.xnk.finance.ledger.AccountItemRepository;
import vn.xnk.finance.ref.RefOrder;
import vn.xnk.finance.ref.RefOrderRepository;

/**
 * Nhắc nợ mỗi sáng (thiết kế F1, {@link DebtReminderPolicy}). Mỗi khoản một giao dịch: dấu đã gửi và sự kiện outbox cùng commit,
 * nên lỗi một khoản không ảnh hưởng khoản khác và chạy lại không gửi trùng. Không cần điểm dừng: khoản đã gửi tự được
 * bỏ qua khi chạy lại từ đầu.
 */
@Component
public class DebtDueReminderJob {

    public static final String JOB = "debt-due-reminder";
    static final Duration LOCK_AT_MOST = Duration.ofMinutes(30);

    /** {@code ran = false} nếu một instance khác đang giữ khóa; {@code sent} là số nhắc nợ vừa phát. */
    public record ReminderRun(boolean ran, int sent, BatchReport report) {
    }

    private final AccountItemRepository items;
    private final RefOrderRepository orders;
    private final AccountItemReminderStore reminders;
    private final FinanceEventPublisher events;
    private final BatchSupport batch;
    private final TransactionTemplate tx;

    public DebtDueReminderJob(AccountItemRepository items, RefOrderRepository orders,
            AccountItemReminderStore reminders, FinanceEventPublisher events, BatchSupport batch,
            TransactionTemplate tx) {
        this.items = items;
        this.orders = orders;
        this.reminders = reminders;
        this.events = events;
        this.batch = batch;
        this.tx = tx;
    }

    public ReminderRun run(LocalDate today) {
        AtomicReference<BatchReport> report = new AtomicReference<>();
        AtomicInteger sent = new AtomicInteger();
        boolean ran = batch.runExclusively(JOB, LOCK_AT_MOST, () -> {
            List<UUID> ids = items.findActiveIdsDueOnOrBefore(today.plusDays(DebtReminderPolicy.DUE_SOON_DAYS));
            report.set(batch.process(JOB, ids, 0, id -> {
                if (Boolean.TRUE.equals(tx.execute(status -> remindOne(id, today)))) {
                    sent.incrementAndGet();
                }
            }, next -> { }));
        });
        return new ReminderRun(ran, sent.get(), report.get());
    }

    /** Đọc lại khoản trong giao dịch: khoản vừa tất toán, hủy hoặc đổi hạn thì theo trạng thái mới. */
    private boolean remindOne(UUID itemId, LocalDate today) {
        AccountItem item = items.findById(itemId).orElse(null);
        if (item == null || !item.isActive() || item.getDueDate() == null
                || item.getOutstandingAmount().signum() <= 0) {
            return false;
        }
        DebtReminderPolicy.Reminder reminder = DebtReminderPolicy.remind(item.getDueDate(), today).orElse(null);
        if (reminder == null || !reminders.markSent(itemId, reminder)) {
            return false;
        }
        events.publish(reminder.kind().eventType(), "AccountItem", itemId, EventEnvelope.Actor.system(JOB),
                payload(item, reminder));
        return true;
    }

    private Map<String, Object> payload(AccountItem item, DebtReminderPolicy.Reminder reminder) {
        UUID orderId = item.getOrderId();
        String orderNo = orderId == null ? null : orders.findById(orderId).map(RefOrder::getNo).orElse(null);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("accountItemId", item.getId().toString());
        payload.put("orderId", orderId == null ? null : orderId.toString());
        payload.put("orderNo", orderNo);
        payload.put("partnerId", item.getPartnerId().toString());
        payload.put("branchId", item.getBranchId().toString());
        payload.put("kind", item.getKind());
        payload.put("currency", item.getCurrency());
        payload.put("outstandingAmount", item.getOutstandingAmount().toPlainString());
        payload.put("dueDate", item.getDueDate().toString());
        payload.put("days", reminder.days());
        return payload;
    }
}
