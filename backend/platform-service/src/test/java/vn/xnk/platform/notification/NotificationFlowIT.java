package vn.xnk.platform.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * T187 (FR-027, R22): {@code document.rejected} tạo thông báo trong ứng dụng và email trong 1 phút,
 * không tạo trùng theo {@code notification.event_id}; đối tác khác không nhận thông báo của đối tác này.
 */
class NotificationFlowIT extends AbstractPlatformIT {

    private static final String LOGISTICS_TOPIC = "xnk.logistics.v1";

    @Test
    void documentRejectedCreatesOneInAppNotificationAndOneEmail() throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID partner = Ids.newUuidV7();
        UUID otherPartner = Ids.newUuidV7();
        UUID document = Ids.newUuidV7();
        UUID order = Ids.newUuidV7();
        UUID submitter = Ids.newUuidV7();
        UUID partnerUser = Ids.newUuidV7();
        UUID otherPartnerUser = Ids.newUuidV7();
        UUID rejector = Ids.newUuidV7();
        String submitterMail = "nguoi-lap-" + submitter + "@xnk.test";
        String partnerMail = "doi-tac-" + partnerUser + "@xnk.test";
        String otherMail = "doi-tac-khac-" + otherPartnerUser + "@xnk.test";

        insertRecipient(submitter, "sub-" + submitter, Realm.INTERNAL, null, Set.of(branch),
                Set.of("document:read"), submitterMail, "vi");
        insertRecipient(partnerUser, "sub-" + partnerUser, Realm.PARTNER, partner, Set.of(),
                Set.of("document:read"), partnerMail, "en");
        insertRecipient(otherPartnerUser, "sub-" + otherPartnerUser, Realm.PARTNER, otherPartner, Set.of(),
                Set.of("document:read"), otherMail, "vi");

        UUID submitted = Ids.newUuidV7();
        publish(LOGISTICS_TOPIC, envelope(submitted, "document.submitted", "Document", document,
                EventEnvelope.Actor.user(submitter, branch, partner),
                payload("documentId", document.toString(), "no", "CI-0042", "type", "COMMERCIAL_INVOICE",
                        "orderId", order.toString(), "partnerId", partner.toString(),
                        "branchId", branch.toString(), "submittedBy", submitter.toString())));

        UUID rejected = Ids.newUuidV7();
        EventEnvelope reject = envelope(rejected, "document.rejected", "Document", document,
                EventEnvelope.Actor.user(rejector, branch, partner),
                payload("documentId", document.toString(), "type", "COMMERCIAL_INVOICE",
                        "orderId", order.toString(), "rejectedBy", rejector.toString(),
                        "reason", "thiếu chữ ký"));
        // Giao lặp cùng một sự kiện: không được tạo thông báo thứ hai.
        publish(LOGISTICS_TOPIC, reject);
        publish(LOGISTICS_TOPIC, reject);

        // Sự kiện mốc cùng aggregateId (cùng partition, giữ thứ tự): khi nó đã xử lý thì các bản giao lặp cũng đã xử lý.
        UUID marker = Ids.newUuidV7();
        publish(LOGISTICS_TOPIC, envelope(marker, "document.approved", "Document", document,
                EventEnvelope.Actor.user(rejector, branch, partner),
                payload("documentId", document.toString(), "type", "COMMERCIAL_INVOICE",
                        "orderId", order.toString(), "approvedBy", rejector.toString())));
        await("thông báo của sự kiện mốc", Duration.ofMinutes(1),
                () -> count("SELECT count(*) FROM platform.notification WHERE event_id = ?", marker) >= 1);

        // Partner user cùng đối tác cũng nhận cùng sự kiện, nên đếm theo người nhận của submitter.
        assertThat(count("SELECT count(*) FROM platform.notification WHERE user_id = ? AND event_id = ?",
                submitter, rejected)).isEqualTo(1);

        assertThat(jdbc.queryForObject("""
                SELECT title FROM platform.notification WHERE user_id = ? AND event_id = ?
                """, String.class, submitter, rejected)).isEqualTo("Chứng từ bị từ chối");
        assertThat(jdbc.queryForObject("""
                SELECT email_status FROM platform.notification WHERE user_id = ? AND event_id = ?
                """, String.class, submitter, rejected)).isEqualTo("SENT");

        await("email tới người lập trong 1 phút", Duration.ofMinutes(1),
                () -> lookupMails(submitterMail).stream().anyMatch(m -> m.contains("Chứng từ bị từ chối")
                        && m.contains("/documents/" + document)));

        // Đối tác cùng tên trong phạm vi nhận thông báo; đối tác khác thì không.
        assertThat(count("SELECT count(*) FROM platform.notification WHERE user_id = ? AND event_id = ?",
                partnerUser, rejected)).isEqualTo(1);
        assertThat(count("SELECT count(*) FROM platform.notification WHERE user_id = ? AND event_id = ?",
                otherPartnerUser, rejected)).isZero();
    }

    private List<String> lookupMails(String to) {
        try {
            return mailsTo(to);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    @Test
    void notificationPreferenceDisablingEmailSkipsEmailButKeepsInAppNotification() throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID document = Ids.newUuidV7();
        UUID submitter = Ids.newUuidV7();
        String mail = "tat-email-" + submitter + "@xnk.test";
        insertRecipient(submitter, "sub-" + submitter, Realm.INTERNAL, null, Set.of(branch),
                Set.of("document:read"), mail, "vi");
        jdbc.update("""
                INSERT INTO platform.notification_preference (id, user_id, type, in_app, email)
                VALUES (?, ?, 'document.rejected', true, false)
                """, Ids.newUuidV7(), submitter);

        UUID submitted = Ids.newUuidV7();
        publish(LOGISTICS_TOPIC, envelope(submitted, "document.submitted", "Document", document,
                EventEnvelope.Actor.user(submitter, branch, null),
                payload("documentId", document.toString(), "no", "BL-7", "type", "BILL_OF_LADING",
                        "orderId", Ids.newUuidV7().toString(), "partnerId", Ids.newUuidV7().toString(),
                        "branchId", branch.toString(), "submittedBy", submitter.toString())));
        UUID rejected = Ids.newUuidV7();
        UUID rejector = Ids.newUuidV7();
        publish(LOGISTICS_TOPIC, envelope(rejected, "document.rejected", "Document", document,
                EventEnvelope.Actor.user(rejector, branch, null),
                payload("documentId", document.toString(), "type", "BILL_OF_LADING",
                        "orderId", Ids.newUuidV7().toString(), "rejectedBy", rejector.toString(),
                        "reason", "sai số")));

        await("thông báo trong ứng dụng", Duration.ofMinutes(1),
                () -> count("SELECT count(*) FROM platform.notification WHERE event_id = ?", rejected) == 1);
        assertThat(jdbc.queryForObject(
                "SELECT email_status FROM platform.notification WHERE event_id = ?", String.class, rejected))
                .isEqualTo("SKIPPED");
        assertThat(lookupMails(mail)).isEmpty();
    }
}
