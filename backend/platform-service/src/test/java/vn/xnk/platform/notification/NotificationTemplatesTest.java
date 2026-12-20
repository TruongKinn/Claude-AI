package vn.xnk.platform.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;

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
}
