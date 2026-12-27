package vn.xnk.finance.ledger;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.messaging.IdempotentEventHandler;
import vn.xnk.finance.ref.RefOrder;
import vn.xnk.finance.ref.RefOrderLine;
import vn.xnk.finance.ref.RefOrderLineRepository;
import vn.xnk.finance.ref.RefOrderRepository;
import vn.xnk.finance.tax.TaxService;

/**
 * Xử lý {@code order.approved} và {@code order.cancelled} từ xnk.trade.v1 (events.md: finance.orders). Mở công nợ, tính
 * thuế ước tính, hủy công nợ khi đơn bị hủy. Idempotent qua {@code processed_event}.
 */
@Component
public class OrderApprovedConsumer {

    public static final String CONSUMER = "finance.orders";
    public static final String TRADE_TOPIC = "xnk.trade.v1";

    private final IdempotentEventHandler idempotent;
    private final ObjectMapper json;
    private final RefOrderRepository orders;
    private final RefOrderLineRepository orderLines;
    private final LedgerService ledger;
    private final TaxService tax;

    public OrderApprovedConsumer(IdempotentEventHandler idempotent, ObjectMapper json, RefOrderRepository orders,
            RefOrderLineRepository orderLines, LedgerService ledger, TaxService tax) {
        this.idempotent = idempotent;
        this.json = json;
        this.orders = orders;
        this.orderLines = orderLines;
        this.ledger = ledger;
        this.tax = tax;
    }

    @KafkaListener(topics = TRADE_TOPIC, groupId = CONSUMER)
    @Transactional
    public void onMessage(String message) {
        JsonNode envelope = json.readTree(message);
        UUID eventId = UUID.fromString(envelope.path("eventId").asString());
        String eventType = envelope.path("eventType").asString();
        JsonNode payload = envelope.path("payload");
        idempotent.handle(CONSUMER, eventId, () -> {
            switch (eventType) {
                case "order.approved" -> approve(payload);
                case "order.cancelled" -> cancel(payload);
                default -> {
                    // Sự kiện khác của trade không thuộc phạm vi finance.
                }
            }
        });
    }

    private void approve(JsonNode p) {
        UUID orderId = UUID.fromString(p.path("orderId").asString());
        UUID partnerId = UUID.fromString(p.path("partnerId").asString());
        UUID branchId = UUID.fromString(p.path("branchId").asString());
        String currency = p.path("currency").asString();
        String direction = p.path("direction").asString();
        BigDecimal total = new BigDecimal(p.path("totalAmount").asString());
        LocalDate orderDate = LocalDate.parse(p.path("orderDate").asString());

        if (orders.findById(orderId).isEmpty()) {
            orders.save(new RefOrder(orderId, p.path("no").asString(), partnerId, branchId, currency, direction,
                    "APPROVED", orderDate));
        }
        ledger.openForOrder(orderId, direction, partnerId, branchId, currency, total, orderDate, paymentTerms(p));

        boolean storeLines = !orderLines.existsByOrderId(orderId);
        List<TaxService.Line> lines = new ArrayList<>();
        JsonNode array = p.path("lines");
        for (int i = 0; i < array.size(); i++) {
            JsonNode line = array.get(i);
            RefOrderLine refLine = new RefOrderLine(orderId, i + 1, UUID.fromString(line.path("productId").asString()),
                    line.path("hsCode").asString(), new BigDecimal(line.path("quantity").asString()),
                    new BigDecimal(line.path("lineTotal").asString()));
            if (storeLines) {
                orderLines.save(refLine);
            }
            lines.add(new TaxService.Line(refLine.getId(), refLine.getHsCode(), refLine.getLineTotal()));
        }
        tax.estimate(orderId, branchId, partnerId, currency, orderDate, lines);
    }

    /** Điều khoản thanh toán là trường tùy chọn: sự kiện cũ hoặc hợp đồng không có điều khoản thì trống. */
    private static List<InstallmentPlan.Term> paymentTerms(JsonNode p) {
        List<InstallmentPlan.Term> terms = new ArrayList<>();
        for (JsonNode term : p.path("paymentTerms")) {
            terms.add(new InstallmentPlan.Term(new BigDecimal(term.path("percent").asString()),
                    DueTrigger.valueOf(term.path("trigger").asString()), term.path("days").asInt()));
        }
        return terms;
    }

    private void cancel(JsonNode p) {
        UUID orderId = UUID.fromString(p.path("orderId").asString());
        orders.findById(orderId).ifPresentOrElse(RefOrder::cancel, () -> {
            throw new IllegalStateException("order.cancelled đến trước order.approved: thử lại sau");
        });
        ledger.cancelForOrder(orderId);
    }
}
