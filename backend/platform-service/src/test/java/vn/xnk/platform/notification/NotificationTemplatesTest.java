package vn.xnk.platform.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class NotificationTemplatesTest {

    @Test
    void chờDuyệtCóMẫuViVàEn() {
        Map<String, String> contract = Map.of("no", "HD-2026-000001", "totalValue", "150000", "currency", "USD");
        var vi = NotificationTemplates.render("contract.submitted", "vi", contract);
        var en = NotificationTemplates.render("contract.submitted", "en", contract);

        assertThat(vi.title()).isEqualTo("Hợp đồng chờ duyệt");
        assertThat(vi.body()).isEqualTo("Hợp đồng HD-2026-000001 (150000 USD) đang chờ duyệt.");
        assertThat(en.body()).isEqualTo("Contract HD-2026-000001 (150000 USD) is waiting for approval.");
    }

    @Test
    void mọiLoạiChờDuyệtĐềuCóMẫu() {
        assertThat(NotificationTemplates.supports("document.submitted")).isTrue();
        assertThat(NotificationTemplates.supports("order.submitted")).isTrue();
        assertThat(NotificationTemplates.supports("contract.submitted")).isTrue();
    }

    @Test
    void aiTựDuyệtĐơnCóMẫuViVàEn() {
        assertThat(NotificationTemplates.supports("order.auto_approved")).isTrue();
        var vi = NotificationTemplates.render("order.auto_approved", "vi", Map.of("no", "DH-2026-000001"));
        var en = NotificationTemplates.render("order.auto_approved", "en", Map.of("no", "DH-2026-000001"));
        assertThat(vi.title()).isEqualTo("AI đã tự duyệt đơn hàng");
        assertThat(vi.body()).contains("DH-2026-000001");
        assertThat(en.body()).contains("DH-2026-000001");
    }

    @Test
    void ngônNgữKhôngHỗTrợDùngTiếngViệt() {
        var msg = NotificationTemplates.render("order.submitted", "fr",
                Map.of("no", "DH-1", "totalAmount", "10", "currency", "USD"));
        assertThat(msg.title()).isEqualTo("Đơn hàng chờ duyệt");
    }

    /** Biến có trong payload theo events.md, dạng phẳng như NotificationConsumer truyền vào. */
    private static Map<String, String> payloadOf(String type) {
        Map<String, String> v = new LinkedHashMap<>();
        switch (type.substring(0, type.indexOf('.'))) {
            case "order" -> v.putAll(Map.of("no", "DH-1", "decision", "CHANGE_REQUESTED", "note", ""));
            case "lc" -> v.putAll(Map.of("lcNo", "LC-1", "deadlineType", "PRESENTATION", "deadline", "2027-01-05",
                    "daysLeft", "3"));
            case "account_item" -> v.putAll(Map.of("kind", "AR", "currency", "USD", "outstandingAmount", "1500.5000",
                    "dueDate", "2027-01-05", "days", "3"));
            default -> v.putAll(Map.of("no", "LH-1", "containerNo", "MSCU1234567", "kind", "DEMURRAGE",
                    "lastFreeDate", "2027-01-05", "days", "3", "documentType", "ALL", "etaDate", "2027-01-05"));
        }
        return v;
    }

    @ParameterizedTest
    @ValueSource(strings = {"order.partner_responded", "lc.deadline_approaching", "account_item.due_soon",
            "account_item.due_today", "account_item.overdue", "shipment.free_time_expiring",
            "shipment.free_time_exceeded", "shipment.document_missing", "shipment.overdue_documents"})
    void sựKiệnMớiCóMẫuHaiNgônNgữKhôngCònBiếnHayMãThô(String type) {
        assertThat(NotificationTemplates.supports(type)).isTrue();
        var vi = NotificationTemplates.render(type, "vi", payloadOf(type));
        var en = NotificationTemplates.render(type, "en", payloadOf(type));
        assertThat(vi.title()).isNotEqualTo(en.title());
        assertThat(vi.body()).isNotEqualTo(en.body());
        for (var msg : new NotificationTemplates.Message[] {vi, en}) {
            assertThat(msg.title() + msg.body()).doesNotContain("{", "}", "null")
                    .doesNotContainPattern("\\b(AR|AP|ALL|DEMURRAGE|PRESENTATION|CHANGE_REQUESTED)\\b");
        }
    }

    @ParameterizedTest
    @CsvSource({"kind,AR,phải thu,receivable,account_item.overdue", "kind,AP,phải trả,payable,account_item.overdue",
            "kind,DEMURRAGE,tại cảng,at the port,shipment.free_time_exceeded",
            "kind,DETENTION,ngoài cảng,outside the port,shipment.free_time_exceeded",
            "deadlineType,LATEST_SHIPMENT,hạn giao hàng,latest shipment date,lc.deadline_approaching",
            "deadlineType,PRESENTATION,xuất trình,presentation,lc.deadline_approaching",
            "deadlineType,EXPIRY,hết hạn,expiry,lc.deadline_approaching",
            "decision,CONFIRMED,đã xác nhận,confirmed,order.partner_responded",
            "decision,CHANGE_REQUESTED,yêu cầu sửa,requested changes,order.partner_responded",
            "documentType,COMMERCIAL_INVOICE,hóa đơn,invoice,shipment.document_missing",
            "documentType,PACKING_LIST,phiếu đóng gói,packing list,shipment.document_missing",
            "documentType,BILL_OF_LADING,đường biển,bill of lading,shipment.document_missing",
            "documentType,AIR_WAYBILL,hàng không,air waybill,shipment.document_missing",
            "documentType,CERTIFICATE_OF_ORIGIN,xuất xứ,origin,shipment.document_missing",
            "documentType,CUSTOMS_DECLARATION,tờ khai hải quan,customs declaration,shipment.document_missing",
            "documentType,ALL,bắt buộc,required,shipment.overdue_documents"})
    void mãNộiBộĐượcĐổiThànhChữ(String field, String code, String vi, String en, String type) {
        Map<String, String> vars = payloadOf(type);
        vars.put(field, code);
        assertThat(NotificationTemplates.render(type, "vi", vars).body()).contains(vi).doesNotContain(code);
        assertThat(NotificationTemplates.render(type, "en", vars).body()).contains(en).doesNotContain(code);
    }

    @Test
    void ghiChúSốĐơnVàSốNgàyĐọcTựNhiên() {
        Map<String, String> order = payloadOf("order.partner_responded");
        order.put("note", "giao sớm {no}");
        assertThat(NotificationTemplates.render("order.partner_responded", "vi", order).body())
                .contains("DH-1. Ghi chú: giao sớm");
        Map<String, String> debt = payloadOf("account_item.due_soon");
        assertThat(NotificationTemplates.render("account_item.due_soon", "vi", debt).body())
                .contains("không gắn đơn hàng").contains("1500.5 USD").contains("còn 3 ngày");
        debt.put("orderNo", "DH-9");
        debt.put("days", "1");
        assertThat(NotificationTemplates.render("account_item.due_soon", "en", debt).body())
                .contains("for order DH-9").contains("1 day left");
        Map<String, String> lc = payloadOf("lc.deadline_approaching");
        lc.put("daysLeft", "0");
        assertThat(NotificationTemplates.render("lc.deadline_approaching", "vi", lc).body()).contains("là hôm nay");
        lc.put("daysLeft", "-2");
        assertThat(NotificationTemplates.render("lc.deadline_approaching", "vi", lc).body()).contains("đã quá 2 ngày");
        lc.put("daysLeft", "-1");
        assertThat(NotificationTemplates.render("lc.deadline_approaching", "en", lc).body()).contains("1 day overdue");
    }
}
