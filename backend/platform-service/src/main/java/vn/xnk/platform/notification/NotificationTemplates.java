package vn.xnk.platform.notification;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

/**
 * Mẫu tiêu đề và nội dung theo loại sự kiện và ngôn ngữ (FR-027). Ngôn ngữ không hỗ trợ thì dùng tiếng Việt.
 * Biến dạng {@code {ten}} được thay bằng giá trị; thiếu biến thì để nguyên khung để dễ phát hiện.
 * Mã nội bộ (AR, DEMURRAGE, loại chứng từ...) được {@link #describe} đổi thành chữ theo ngôn ngữ trước khi thay.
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
                    "Exchange rate updated", "{currency} rate for {rateDate}: {rateToBase}.")),
            Map.entry("order.partner_responded", new Template(
                    "Đối tác phản hồi đơn hàng", "Đối tác {decisionText} đơn hàng {no}.{noteText}",
                    "Partner responded to an order", "The partner {decisionText} order {no}.{noteText}")),
            Map.entry("lc.deadline_approaching", new Template(
                    "Nhắc hạn L/C", "L/C {lcNo}: {deadlineText} là {deadline}, {leftText}.",
                    "L/C deadline reminder", "L/C {lcNo}: the {deadlineText} is {deadline}, {leftText}.")),
            Map.entry("account_item.due_soon", new Template(
                    "Công nợ sắp đến hạn",
                    "Khoản {kindText} {orderText} còn {amountText} {currency}, đến hạn ngày {dueDate} ({leftText}).",
                    "Payment due soon",
                    "The {kindText} {orderText} has {amountText} {currency} outstanding, due on {dueDate} ({leftText}).")),
            Map.entry("account_item.due_today", new Template(
                    "Công nợ đến hạn hôm nay",
                    "Khoản {kindText} {orderText} còn {amountText} {currency}, đến hạn hôm nay ({dueDate}).",
                    "Payment due today",
                    "The {kindText} {orderText} has {amountText} {currency} outstanding, due today ({dueDate}).")),
            Map.entry("account_item.overdue", new Template(
                    "Công nợ quá hạn",
                    "Khoản {kindText} {orderText} còn {amountText} {currency}, đã quá hạn {daysText} (hạn {dueDate}).",
                    "Payment overdue",
                    "The {kindText} {orderText} has {amountText} {currency} outstanding, {daysText} overdue (due {dueDate}).")),
            Map.entry("shipment.free_time_expiring", new Template(
                    "Sắp hết ngày miễn phí container",
                    "Container {containerNo} của lô hàng {no}: ngày miễn phí {kindText} cuối cùng là {lastFreeDate}, {leftText}.",
                    "Container free time expiring",
                    "Container {containerNo} of shipment {no}: the last free day for {kindText} is {lastFreeDate}, {leftText}.")),
            Map.entry("shipment.free_time_exceeded", new Template(
                    "Container đã quá ngày miễn phí",
                    "Container {containerNo} của lô hàng {no} đã quá ngày miễn phí {kindText} {daysText} (ngày cuối {lastFreeDate}), có thể đang phát sinh phí.",
                    "Container free time exceeded",
                    "Container {containerNo} of shipment {no} is {daysText} past its free time for {kindText} (last free day {lastFreeDate}); charges may be accruing.")),
            Map.entry("shipment.document_missing", new Template(
                    "Lô hàng còn thiếu chứng từ",
                    "Lô hàng {no} sắp đến nơi nhưng {documentText} còn thiếu hoặc chưa được duyệt.",
                    "Shipment document missing",
                    "Shipment {no} is arriving soon but the {documentText} is missing or not yet approved.")),
            Map.entry("shipment.overdue_documents", new Template(
                    "Chứng từ lô hàng quá hạn",
                    "Lô hàng {no} đã quá ngày dự kiến đến nhưng {documentText} còn thiếu hoặc chưa được duyệt.",
                    "Shipment documents overdue",
                    "Shipment {no} is past its estimated arrival but the {documentText} is missing or not yet approved.")));

    /** Chữ hiển thị của một mã nội bộ. */
    private record Label(String vi, String en) {

        String in(boolean english) {
            return english ? en : vi;
        }
    }

    private static final Label REQUIRED_DOCUMENTS = new Label("bộ chứng từ bắt buộc", "required document set");

    private static final Map<String, Label> DOCUMENTS = Map.of(
            "COMMERCIAL_INVOICE", new Label("hóa đơn thương mại", "commercial invoice"),
            "PACKING_LIST", new Label("phiếu đóng gói", "packing list"),
            "BILL_OF_LADING", new Label("vận đơn đường biển", "bill of lading"),
            "AIR_WAYBILL", new Label("vận đơn hàng không", "air waybill"),
            "CERTIFICATE_OF_ORIGIN", new Label("giấy chứng nhận xuất xứ", "certificate of origin"),
            "CUSTOMS_DECLARATION", new Label("tờ khai hải quan", "customs declaration"));

    private static final Map<String, Label> KINDS = Map.of(
            "AR", new Label("phải thu", "receivable"),
            "AP", new Label("phải trả", "payable"),
            "DEMURRAGE", new Label("lưu container tại cảng", "container storage at the port"),
            "DETENTION", new Label("giữ container ngoài cảng", "container use outside the port"));

    private static final Map<String, Label> DEADLINES = Map.of(
            "LATEST_SHIPMENT", new Label("hạn giao hàng", "latest shipment date"),
            "PRESENTATION", new Label("hạn xuất trình chứng từ", "document presentation deadline"),
            "EXPIRY", new Label("ngày hết hạn", "expiry date"));

    private static final Map<String, Label> DECISIONS = Map.of(
            "CONFIRMED", new Label("đã xác nhận", "confirmed"),
            "CHANGE_REQUESTED", new Label("yêu cầu sửa", "requested changes to"));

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
        Map<String, String> readable = describe(vars, english);
        return new Message(fill(title, readable), fill(body, readable));
    }

    /** Thêm biến dạng chữ cho các mã nội bộ, số ngày và số tiền; biến gốc giữ nguyên. */
    private static Map<String, String> describe(Map<String, String> vars, boolean english) {
        Map<String, String> out = new HashMap<>(vars);
        label(out, vars.get("kind"), "kindText", KINDS, english);
        label(out, vars.get("deadlineType"), "deadlineText", DEADLINES, english);
        label(out, vars.get("decision"), "decisionText", DECISIONS, english);
        out.put("documentText", DOCUMENTS.getOrDefault(vars.getOrDefault("documentType", ""), REQUIRED_DOCUMENTS)
                .in(english));
        String note = vars.get("note");
        out.put("noteText", note == null || note.isBlank() ? "" : (english ? " Note: " : " Ghi chú: ") + note.trim());
        String orderNo = vars.get("orderNo");
        if (orderNo == null || orderNo.isBlank()) {
            out.put("orderText", english ? "without an order" : "không gắn đơn hàng");
        } else {
            out.put("orderText", (english ? "for order " : "của đơn hàng ") + orderNo);
        }
        String amount = vars.get("outstandingAmount");
        if (amount != null) {
            out.put("amountText", plainAmount(amount));
        }
        String days = vars.getOrDefault("daysLeft", vars.get("days"));
        if (days != null) {
            String count = english ? days + ("1".equals(days) ? " day" : " days") : days + " ngày";
            out.put("daysText", count);
            if ("0".equals(days)) {
                out.put("leftText", english ? "which is today" : "là hôm nay");
            } else if (days.startsWith("-")) {
                String past = days.substring(1);
                out.put("leftText", english ? past + ("1".equals(past) ? " day" : " days") + " overdue"
                        : "đã quá " + past + " ngày");
            } else {
                out.put("leftText", english ? count + " left" : "còn " + count);
            }
        }
        return out;
    }

    private static void label(Map<String, String> out, String code, String target, Map<String, Label> labels,
            boolean english) {
        if (code != null) {
            Label label = labels.get(code);
            out.put(target, label == null ? code : label.in(english));
        }
    }

    /** Bỏ số 0 thừa sau dấu thập phân: "1500.5000" thành "1500.5". */
    private static String plainAmount(String amount) {
        try {
            return new BigDecimal(amount).stripTrailingZeros().toPlainString();
        } catch (NumberFormatException ex) {
            return amount;
        }
    }

    static String fill(String template, Map<String, String> vars) {
        String out = template;
        for (Map.Entry<String, String> e : vars.entrySet()) {
            out = out.replace("{" + e.getKey() + "}", e.getValue() == null ? "" : e.getValue());
        }
        return out;
    }
}
