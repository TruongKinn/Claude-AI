package vn.xnk.platform.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * Nhắc chứng từ thiếu (Task 6): gửi đúng người lập đã định sẵn; nếu người đó không còn trong bản sao phạm vi
 * thì chuyển cho người có {@code shipment:manage} trong chi nhánh của lô.
 */
class ShipmentReminderNotificationIT extends AbstractPlatformIT {

    private static final String LOGISTICS_TOPIC = "xnk.logistics.v1";

    @Test
    void missingDocumentReminderGoesToTheDesignatedPreparer() throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID preparer = Ids.newUuidV7();
        insertRecipient(preparer, "sub-" + preparer, Realm.INTERNAL, null, Set.of(branch),
                Set.of("document:create"), "nguoi-lap-" + preparer + "@xnk.test", "vi");

        UUID event = Ids.newUuidV7();
        publish(LOGISTICS_TOPIC, envelope(event, "shipment.document_missing", "Shipment", Ids.newUuidV7(),
                EventEnvelope.Actor.system("shipment-document-reminder"),
                payload("shipmentId", Ids.newUuidV7().toString(), "no", "LH-0875",
                        "documentType", "CUSTOMS_DECLARATION", "etaDate", "2026-12-20",
                        "recipientUserId", preparer.toString(), "branchId", branch.toString())));

        await("thông báo tới người lập", Duration.ofMinutes(1),
                () -> count("SELECT count(*) FROM platform.notification WHERE user_id = ? AND event_id = ?",
                        preparer, event) == 1);
        assertThat(jdbc.queryForObject("""
                SELECT body FROM platform.notification WHERE user_id = ? AND event_id = ?
                """, String.class, preparer, event)).contains("LH-0875").contains("CUSTOMS_DECLARATION");
    }

    @Test
    void reminderFallsBackToShipmentManagersWhenPreparerIsGone() throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID manager = Ids.newUuidV7();
        UUID goneUser = Ids.newUuidV7();
        insertRecipient(manager, "sub-" + manager, Realm.INTERNAL, null, Set.of(branch),
                Set.of("shipment:manage"), "quan-ly-" + manager + "@xnk.test", "vi");

        UUID event = Ids.newUuidV7();
        publish(LOGISTICS_TOPIC, envelope(event, "shipment.overdue_documents", "Shipment", Ids.newUuidV7(),
                EventEnvelope.Actor.system("shipment-document-reminder"),
                payload("shipmentId", Ids.newUuidV7().toString(), "no", "LH-0861", "etaDate", "2026-12-18",
                        "recipientUserId", goneUser.toString(), "branchId", branch.toString())));

        await("thông báo chuyển cho quản lý lô", Duration.ofMinutes(1),
                () -> count("SELECT count(*) FROM platform.notification WHERE user_id = ? AND event_id = ?",
                        manager, event) == 1);
        assertThat(count("SELECT count(*) FROM platform.notification WHERE user_id = ? AND event_id = ?",
                goneUser, event)).isZero();
    }
}
