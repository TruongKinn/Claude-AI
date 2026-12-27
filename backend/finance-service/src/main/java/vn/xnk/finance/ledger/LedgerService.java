package vn.xnk.finance.ledger;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.util.Ids;
import vn.xnk.common.util.Money;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.finance.common.FinanceEventPublisher;
import vn.xnk.finance.common.FinanceSystem;
import vn.xnk.finance.rate.ExchangeRate;
import vn.xnk.finance.rate.ExchangeRateService;
import vn.xnk.finance.reminder.AccountItemReminderStore;

/**
 * Sổ công nợ (FR-018, FR-019, FR-022). Mở công nợ khi đơn được duyệt, ghi thanh toán và phân bổ vào công nợ,
 * phát {@code payment.received}. Mọi quy đổi dùng tỷ giá đúng ngày giao dịch và lưu {@code rate_id}.
 */
@Service
public class LedgerService {

    static final String BASE = "VND";
    static final String EVENT_RECEIVED = "payment.received";
    static final String METHOD_MANUAL = "MANUAL";
    public static final String METHOD_RECON = "RECON_FILE";

    private final AccountItemRepository items;
    private final PaymentRepository payments;
    private final PaymentAllocationRepository allocations;
    private final ExchangeRateService rates;
    private final FinanceEventPublisher events;
    private final AuditPublisher audit;
    private final AccountItemReminderStore reminders;

    public LedgerService(AccountItemRepository items, PaymentRepository payments,
            PaymentAllocationRepository allocations, ExchangeRateService rates, FinanceEventPublisher events,
            AuditPublisher audit, AccountItemReminderStore reminders) {
        this.items = items;
        this.payments = payments;
        this.allocations = allocations;
        this.rates = rates;
        this.events = events;
        this.audit = audit;
        this.reminders = reminders;
    }

    /**
     * Mở công nợ cho đơn đã duyệt: xuất khẩu tạo AR, nhập khẩu tạo AP, mỗi điều khoản thanh toán một khoản. Không có điều
     * khoản thì một khoản, chưa có hạn. Đã có thì trả lại các dòng cũ (idempotent).
     */
    @Transactional
    public List<AccountItem> openForOrder(UUID orderId, String direction, UUID partnerId, UUID branchId, String currency,
            BigDecimal total, LocalDate orderDate, List<InstallmentPlan.Term> terms) {
        String kind = "EXPORT".equals(direction) ? "AR" : "AP";
        List<AccountItem> existing = items.findAllByOrderIdAndKind(orderId, kind);
        if (!existing.isEmpty()) {
            return existing;
        }
        ExchangeRate rate = BASE.equals(currency) ? null : rates.requireRate(currency, orderDate);
        List<AccountItem> opened = new ArrayList<>();
        // Quy đổi theo số lũy kế rồi lấy hiệu: tổng VND của các đợt đúng bằng VND của cả đơn, không đợt nào âm.
        BigDecimal cumulative = BigDecimal.ZERO;
        BigDecimal baseBefore = BigDecimal.ZERO;
        for (InstallmentPlan.Installment installment : InstallmentPlan.split(total, currency, terms,
                orderDate)) {
            cumulative = cumulative.add(installment.amount());
            BigDecimal baseAfter = rate == null ? cumulative
                    : CurrencyConverter.convert(Money.of(cumulative, currency), rate).baseAmount();
            opened.add(items.save(new AccountItem(Ids.newUuidV7(), FinanceSystem.ACTOR, kind, partnerId, branchId,
                    orderId, currency, installment, baseAfter.subtract(baseBefore), orderDate,
                    rate == null ? null : rate.getId())));
            baseBefore = baseAfter;
        }
        return opened;
    }

    /** Điền hạn cho các đợt đang chờ mốc {@code trigger} của đơn (F1); hạn đã có không bị ghi đè. */
    @Transactional
    public void fillDueDates(UUID orderId, DueTrigger trigger, LocalDate eventDate) {
        items.findAllByOrderId(orderId).forEach(i -> i.fillDueDate(trigger, eventDate, FinanceSystem.ACTOR));
    }

    /**
     * Kế toán đặt hoặc sửa hạn của khoản đang mở; ghi kiểm toán kèm lý do. Đổi hạn thì xóa dấu nhắc nợ đã gửi để bắt đầu
     * lại chuỗi nhắc theo hạn mới.
     */
    @Transactional
    public AccountItem changeDueDate(AccessContext ctx, UUID itemId, LocalDate dueDate, String reason) {
        AccountItem item = items.findScopedById(itemId, ctx).orElseThrow(LedgerService::notFound);
        if (!item.isActive()) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Chỉ sửa hạn của công nợ đang mở, trạng thái hiện tại: " + item.getStatus());
        }
        LocalDate before = item.getDueDate();
        if (!dueDate.equals(before)) {
            reminders.deleteForItem(itemId);
        }
        item.changeDueDate(dueDate, ctx.userId());
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("dueDate", dueDate.toString());
        after.put("reason", reason);
        Map<String, Object> old = new HashMap<>();
        old.put("dueDate", before == null ? null : before.toString());
        audit.publish(AuditPublisher.Kind.CHANGE, "account_item.due_date", "AccountItem", itemId, item.getBranchId(),
                item.getPartnerId(), EventEnvelope.Actor.user(ctx.userId(), item.getBranchId(), item.getPartnerId()),
                old, after);
        return item;
    }

    /** Hủy công nợ đang mở của đơn bị hủy (events.md: order.cancelled). Khoản đã thanh toán không bị hủy. */
    @Transactional
    public void cancelForOrder(UUID orderId) {
        for (AccountItem item : items.findAllByOrderId(orderId)) {
            if (AccountItem.OPEN.equals(item.getStatus())) {
                item.cancel(FinanceSystem.ACTOR);
            }
        }
    }

    /**
     * Ghi một thanh toán và phân bổ vào công nợ. Ràng buộc: tổng phân bổ không vượt số tiền thanh toán; mỗi khoản không
     * vượt số còn lại; đối tác, đồng tiền và chiều phải khớp; mọi truy cập đi qua phạm vi (404 nếu ngoài phạm vi).
     */
    @Transactional
    public PostedPayment post(AccessContext ctx, Posting cmd) {
        requirePositive(cmd.amount(), "amount");
        if (!"IN".equals(cmd.direction()) && !"OUT".equals(cmd.direction())) {
            throw invalid("direction", "Chiều thanh toán phải là IN hoặc OUT");
        }
        BigDecimal allocatedTotal = BigDecimal.ZERO;
        for (Allocation allocation : cmd.allocations()) {
            requirePositive(allocation.amount(), "allocations");
            allocatedTotal = allocatedTotal.add(allocation.amount());
        }
        if (allocatedTotal.compareTo(cmd.amount()) > 0) {
            throw invalid("allocations", "Tổng phân bổ vượt số tiền thanh toán");
        }
        if (!ScopeSpecifications.allows(ctx, cmd.branchId(), cmd.partnerId(), cmd.currency())) {
            throw notFound();
        }

        Map<UUID, BigDecimal> perItem = new LinkedHashMap<>();
        Map<UUID, AccountItem> loaded = new HashMap<>();
        for (Allocation allocation : cmd.allocations()) {
            AccountItem item = loaded.computeIfAbsent(allocation.accountItemId(), id -> items.findScopedById(id, ctx)
                    .orElseThrow(LedgerService::notFound));
            checkMatches(item, cmd);
            perItem.merge(item.getId(), allocation.amount(), BigDecimal::add);
        }
        for (Map.Entry<UUID, BigDecimal> entry : perItem.entrySet()) {
            if (entry.getValue().compareTo(loaded.get(entry.getKey()).getOutstandingAmount()) > 0) {
                throw invalid("allocations", "Phân bổ vượt số còn lại của công nợ");
            }
        }

        LocalDate paidOn = BusinessDates.businessDate(cmd.paidAt());
        ExchangeRate rate = BASE.equals(cmd.currency()) ? null : rates.requireRate(cmd.currency(), paidOn);
        UUID actor = ctx.userId();
        Payment payment = payments.save(new Payment(Ids.newUuidV7(), actor, cmd.direction(), cmd.partnerId(),
                cmd.branchId(), cmd.currency(), cmd.amount(), cmd.paidAt(), cmd.method(), cmd.reconciliationFileId()));

        List<PaymentAllocation> saved = new ArrayList<>();
        for (Allocation allocation : cmd.allocations()) {
            AccountItem item = loaded.get(allocation.accountItemId());
            BigDecimal base = allocation.amount();
            UUID rateId = null;
            if (rate != null) {
                CurrencyConverter.Conversion conversion = CurrencyConverter.convert(
                        Money.of(allocation.amount(), cmd.currency()), rate);
                base = conversion.baseAmount();
                rateId = conversion.rateId();
            }
            saved.add(allocations.save(new PaymentAllocation(Ids.newUuidV7(), payment.getId(), item.getId(),
                    allocation.amount(), rateId, base, cmd.partnerId(), cmd.branchId(), cmd.currency())));
        }
        for (Map.Entry<UUID, BigDecimal> entry : perItem.entrySet()) {
            loaded.get(entry.getKey()).applyPayment(entry.getValue(), actor);
        }
        publishReceived(payment, actor);
        return new PostedPayment(payment, saved);
    }

    /** Công nợ đang mở của một đơn, theo loại (AR hoặc AP), theo thứ tự trả: hạn sớm trước, chưa có hạn sau cùng. */
    @Transactional(readOnly = true)
    public List<AccountItem> openItemsOfOrder(UUID orderId, String kind) {
        return items.findAllByOrderIdAndKind(orderId, kind).stream()
                .filter(AccountItem::isActive)
                .sorted(Comparator.comparing(AccountItem::getDueDate, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(AccountItem::getInstallmentNo))
                .toList();
    }

    public record Allocation(UUID accountItemId, BigDecimal amount) {
    }

    public record Posting(String direction, UUID partnerId, UUID branchId, String currency, BigDecimal amount,
            Instant paidAt, List<Allocation> allocations, String method, UUID reconciliationFileId) {
    }

    public record PostedPayment(Payment payment, List<PaymentAllocation> allocations) {
    }

    private void checkMatches(AccountItem item, Posting cmd) {
        if (!item.getPartnerId().equals(cmd.partnerId()) || !item.getCurrency().equals(cmd.currency())) {
            throw invalid("allocations", "Công nợ không cùng đối tác hoặc đồng tiền với thanh toán");
        }
        boolean receivable = "AR".equals(item.getKind());
        if (receivable != "IN".equals(cmd.direction())) {
            throw invalid("allocations", "Chiều thanh toán không khớp loại công nợ");
        }
        if (AccountItem.SETTLED.equals(item.getStatus()) || AccountItem.CANCELLED.equals(item.getStatus())) {
            throw invalid("allocations", "Công nợ đã tất toán hoặc đã hủy");
        }
    }

    private void publishReceived(Payment payment, UUID actor) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("paymentId", payment.getId().toString());
        payload.put("partnerId", payment.getPartnerId().toString());
        payload.put("branchId", payment.getBranchId().toString());
        payload.put("direction", "IN".equals(payment.getDirection()) ? "INCOMING" : "OUTGOING");
        payload.put("currency", payment.getCurrency());
        payload.put("amount", payment.getAmount().toPlainString());
        payload.put("paidAt", payment.getPaidAt().toString());
        EventEnvelope.Actor eventActor = actor == null || FinanceSystem.ACTOR.equals(actor)
                ? EventEnvelope.Actor.system("finance-service")
                : EventEnvelope.Actor.user(actor, payment.getBranchId(), payment.getPartnerId());
        events.publish(EVENT_RECEIVED, "Payment", payment.getId(), eventActor, payload);
    }

    private static void requirePositive(BigDecimal value, String field) {
        if (value == null || value.signum() <= 0) {
            throw invalid(field, "Số tiền phải lớn hơn 0");
        }
    }

    static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }

    static ApiException notFound() {
        return new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy công nợ");
    }
}
