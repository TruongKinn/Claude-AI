package vn.xnk.finance.support;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import tools.jackson.databind.ObjectMapper;

/** Dựng thông điệp sự kiện của trade và logistics cho test consumer. */
public final class TradeEvents {

    private static final ObjectMapper JSON = new ObjectMapper();

    /** Đơn dùng trong test; các with* trả bản sao. */
    public record Order(UUID id, String no, UUID partner, UUID branch, String currency, String direction,
            LocalDate date, List<Map<String, Object>> lines, List<Map<String, Object>> terms) {

        public static Order of(String direction, UUID branch, LocalDate date) {
            UUID id = UUID.randomUUID();
            return new Order(id, "DH-" + id.toString().substring(0, 8), UUID.randomUUID(), branch, "VND", direction,
                    date, List.of(), List.of());
        }

        public Order currency(String value) {
            return new Order(id, no, partner, branch, value, direction, date, lines, terms);
        }

        public Order line(UUID product, String hsCode, String quantity, String total) {
            List<Map<String, Object>> next = new ArrayList<>(lines);
            next.add(Map.of("productId", product.toString(), "hsCode", hsCode, "quantity", quantity,
                    "lineTotal", total));
            return new Order(id, no, partner, branch, currency, direction, date, next, terms);
        }

        public Order term(String percent, String trigger, int days) {
            List<Map<String, Object>> next = new ArrayList<>(terms);
            next.add(Map.of("percent", percent, "trigger", trigger, "days", days));
            return new Order(id, no, partner, branch, currency, direction, date, lines, next);
        }
    }

    private TradeEvents() {
    }

    public static String approved(Order order, String total) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("orderId", order.id().toString());
        payload.put("no", order.no());
        payload.put("partnerId", order.partner().toString());
        payload.put("branchId", order.branch().toString());
        payload.put("currency", order.currency());
        payload.put("direction", order.direction());
        payload.put("totalAmount", total);
        payload.put("orderDate", order.date().toString());
        payload.put("lines", order.lines());
        if (!order.terms().isEmpty()) {
            payload.put("paymentTerms", order.terms());
        }
        return envelope("order.approved", Instant.now(), payload);
    }

    public static String cancelled(Order order) {
        return envelope("order.cancelled", Instant.now(),
                Map.of("orderId", order.id().toString(), "reason", "Khách đổi ý"));
    }

    public static String shipment(Order order, String toStatus, Instant occurredAt, String atd, String ata) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("shipmentId", UUID.randomUUID().toString());
        payload.put("no", "LH-1");
        payload.put("orderId", order.id().toString());
        payload.put("partnerId", order.partner().toString());
        payload.put("branchId", order.branch().toString());
        payload.put("fromStatus", "BOOKED");
        payload.put("toStatus", toStatus);
        payload.put("atd", atd);
        payload.put("ata", ata);
        return envelope("shipment.status_changed", occurredAt, payload);
    }

    private static String envelope(String type, Instant occurredAt, Map<String, Object> payload) {
        return JSON.writeValueAsString(Map.of("eventId", UUID.randomUUID().toString(), "eventType", type,
                "schemaVersion", 1, "occurredAt", occurredAt.toString(), "payload", payload));
    }
}
