package vn.xnk.platform.notification;

import java.util.Map;

/**
 * Mẫu tiêu đề và nội dung theo loại sự kiện và ngôn ngữ (FR-027). Ngôn ngữ không hỗ trợ thì dùng tiếng Việt.
 * Biến dạng {@code {ten}} được thay bằng giá trị; thiếu biến thì để nguyên khung để dễ phát hiện.
 */
public final class NotificationTemplates {

    public record Message(String title, String body) {
    }

    private record Template(String titleVi, String bodyVi, String titleEn, String bodyEn) {
    }

    private static final Map<String, Template> TEMPLATES = Map.ofEntries(
            Map.entry("document.submitted", new Template(
                    "Chứng từ chờ duyệt", "Chứng từ {type} {no} đang chờ bạn duyệt.",
                    "Document awaiting approval", "Document {type} {no} is waiting for your approval.")),
            Map.entry("contract.submitted", new Template(
                    "Hợp đồng chờ duyệt", "Hợp đồng {no} ({totalValue} {currency}) đang chờ duyệt.",
                    "Contract awaiting approval", "Contract {no} ({totalValue} {currency}) is waiting for approval.")),
            Map.entry("order.submitted", new Template(
                    "Đơn hàng chờ duyệt", "Đơn hàng {no} ({totalAmount} {currency}) đang chờ duyệt.",
                    "Order awaiting approval", "Order {no} ({totalAmount} {currency}) is waiting for approval.")),
            Map.entry("document.approved", new Template(
                    "Chứng từ đã được duyệt", "Chứng từ {type} của đơn {orderId} đã được duyệt.",
                    "Document approved", "Document {type} for order {orderId} was approved.")),
            Map.entry("document.rejected", new Template(
                    "Chứng từ bị từ chối", "Chứng từ {type} bị từ chối: {reason}",
                    "Document rejected", "Document {type} was rejected: {reason}")),
            Map.entry("order.approved", new Template(
                    "Đơn hàng đã được duyệt", "Đơn hàng {no} đã được duyệt.",
                    "Order approved", "Order {no} was approved.")),
            Map.entry("order.auto_approved", new Template(
                    "AI đã tự duyệt đơn hàng", "AI đã tự duyệt đơn hàng {no}. Vào màn hình AI tự duyệt để xem lý do hoặc hủy duyệt.",
                    "AI auto-approved an order", "The AI auto-approved order {no}. Open the AI auto-approval screen to review it or revoke.")),
            Map.entry("order.cancelled", new Template(
                    "Đơn hàng bị hủy", "Đơn hàng {orderId} đã bị hủy: {reason}",
                    "Order cancelled", "Order {orderId} was cancelled: {reason}")),
            Map.entry("contract.approved", new Template(
                    "Hợp đồng đã được duyệt", "Hợp đồng {no} đã được duyệt.",
                    "Contract approved", "Contract {no} was approved.")),
            Map.entry("shipment.status_changed", new Template(
                    "Lô hàng đổi trạng thái", "Lô hàng {no}: {fromStatus} chuyển sang {toStatus}.",
                    "Shipment status changed", "Shipment {no}: {fromStatus} changed to {toStatus}.")),
            Map.entry("payment.received", new Template(
                    "Đã ghi nhận thanh toán", "Đã ghi nhận thanh toán {amount} {currency}.",
                    "Payment received", "Payment of {amount} {currency} was recorded.")),
            Map.entry("exchange_rate.updated", new Template(
                    "Tỷ giá đã cập nhật", "Tỷ giá {currency} ngày {rateDate}: {rateToBase}.",
                    "Exchange rate updated", "{currency} rate for {rateDate}: {rateToBase}.")));

    private NotificationTemplates() {
    }

    public static boolean supports(String type) {
        return TEMPLATES.containsKey(type);
    }

    public static Message render(String type, String locale, Map<String, String> vars) {
        Template t = TEMPLATES.get(type);
        if (t == null) {
            throw new IllegalArgumentException("Không có mẫu thông báo cho " + type);
        }
        boolean english = "en".equalsIgnoreCase(locale);
        String title = english ? t.titleEn() : t.titleVi();
        String body = english ? t.bodyEn() : t.bodyVi();
        return new Message(fill(title, vars), fill(body, vars));
    }

    static String fill(String template, Map<String, String> vars) {
        String out = template;
        for (Map.Entry<String, String> e : vars.entrySet()) {
            out = out.replace("{" + e.getKey() + "}", e.getValue() == null ? "" : e.getValue());
        }
        return out;
    }
}
