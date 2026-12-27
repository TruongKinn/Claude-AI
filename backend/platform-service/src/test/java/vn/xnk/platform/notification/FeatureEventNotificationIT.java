package vn.xnk.platform.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/** Người nhận và liên kết của các sự kiện thuộc sáu tính năng mới: đúng quyền, đúng chi nhánh, không gửi đối tác. */
class FeatureEventNotificationIT extends AbstractPlatformIT {

    private record Case(String topic, String type, String permission, String idField, String linkPrefix,
            Map<String, Object> extra) {
    }

    private static final List<Case> CASES = List.of(
            new Case("xnk.trade.v1", "order.partner_responded", "order:update", "orderId", "/orders/",
                    payload("no", "DH-1", "decision", "CONFIRMED", "note", "")),
            new Case("xnk.trade.v1", "lc.deadline_approaching", "contract:read", "lcId", "/letters-of-credit/",
                    payload("lcNo", "LC-1", "deadlineType", "EXPIRY", "deadline", "2027-01-05", "daysLeft", 7)),
            new Case("xnk.finance.v1", "account_item.due_soon", "payment:record", "accountItemId", "/ledger/", debt()),
            new Case("xnk.finance.v1", "account_item.due_today", "payment:record", "accountItemId", "/ledger/",
                    debt()),
            new Case("xnk.finance.v1", "account_item.overdue", "finance:view", "accountItemId", "/ledger/", debt()),
            new Case("xnk.logistics.v1", "shipment.free_time_expiring", "shipment:manage", "shipmentId",
                    "/shipments/", freeTime()),
            new Case("xnk.logistics.v1", "shipment.free_time_exceeded", "document:approve", "shipmentId",
                    "/shipments/", freeTime()));

    private static Map<String, Object> debt() {
        // orderNo null là hợp lệ với khoản nợ không gắn đơn.
        return payload("orderNo", null, "kind", "AR", "currency", "USD", "outstandingAmount", "10.0000",
                "dueDate", "2027-01-05", "days", 3);
    }

    private static Map<String, Object> freeTime() {
        return payload("no", "LH-1", "containerNo", "MSCU1234567", "kind", "DETENTION", "lastFreeDate", "2027-01-05",
                "days", 2);
    }

    @TestFactory
    List<DynamicTest> recipientsAndLinks() {
        List<DynamicTest> tests = new ArrayList<>();
        for (Case c : CASES) {
            tests.add(DynamicTest.dynamicTest(c.type(), () -> check(c)));
        }
        return tests;
    }

    private void check(Case c) throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID partner = Ids.newUuidV7();
        UUID holder = user(Realm.INTERNAL, null, branch, c.permission());
        user(Realm.INTERNAL, null, Ids.newUuidV7(), c.permission());
        user(Realm.INTERNAL, null, branch, "partner:read");
        user(Realm.PARTNER, partner, null, c.permission());

        UUID event = Ids.newUuidV7();
        UUID id = Ids.newUuidV7();
        Map<String, Object> payload = payload(c.idField(), id.toString(), "partnerId", partner.toString(),
                "branchId", branch.toString());
        payload.putAll(c.extra());
        publish(c.topic(), envelope(event, c.type(), "Aggregate", id, EventEnvelope.Actor.system("it"), payload));

        await("thông báo " + c.type(), Duration.ofMinutes(1),
                () -> count("SELECT count(*) FROM platform.notification WHERE event_id = ?", event) >= 1);
        // Mọi người nhận của một sự kiện được ghi trong cùng một transaction.
        assertThat(jdbc.queryForList("SELECT user_id FROM platform.notification WHERE event_id = ?", UUID.class,
                event)).containsExactly(holder);
        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM platform.notification WHERE event_id = ?", event);
        assertThat(row.values()).contains(c.linkPrefix() + id);
        assertThat((String) row.get("body")).doesNotContain("{").doesNotContain("null");
    }

    @Test
    void missingDocumentReminderMovesToShipmentManagersOnlyWhenPreparerIsUnknown() throws Exception {
        UUID branch = Ids.newUuidV7();
        UUID preparer = user(Realm.INTERNAL, null, branch, "document:create");
        UUID manager = user(Realm.INTERNAL, null, branch, "shipment:manage");
        UUID approver = user(Realm.INTERNAL, null, branch, "document:approve");
        user(Realm.INTERNAL, null, Ids.newUuidV7(), "shipment:manage");
        UUID gone = Ids.newUuidV7();

        assertThat(reminded("shipment.document_missing", preparer, branch)).containsExactly(preparer);
        assertThat(reminded("shipment.document_missing", gone, branch)).containsExactly(manager);
        assertThat(reminded("shipment.overdue_documents", preparer, branch))
                .containsExactlyInAnyOrder(preparer, approver);
        assertThat(reminded("shipment.overdue_documents", gone, branch))
                .containsExactlyInAnyOrder(manager, approver);
    }

    private List<UUID> reminded(String type, UUID recipient, UUID branch) throws Exception {
        UUID event = Ids.newUuidV7();
        UUID shipment = Ids.newUuidV7();
        publish("xnk.logistics.v1", envelope(event, type, "Shipment", shipment, EventEnvelope.Actor.system("it"),
                payload("shipmentId", shipment.toString(), "no", "LH-1", "documentType", "ALL", "etaDate",
                        "2027-01-05", "recipientUserId", recipient.toString(), "branchId", branch.toString())));
        await("thông báo " + type, Duration.ofMinutes(1),
                () -> count("SELECT count(*) FROM platform.notification WHERE event_id = ?", event) >= 1);
        assertThat(jdbc.queryForList("SELECT DISTINCT link FROM platform.notification WHERE event_id = ?",
                String.class, event)).containsExactly("/shipments/" + shipment);
        return jdbc.queryForList("SELECT user_id FROM platform.notification WHERE event_id = ?", UUID.class, event);
    }

    private UUID user(Realm realm, UUID partner, UUID branch, String permission) {
        UUID id = Ids.newUuidV7();
        insertRecipient(id, "sub-" + id, realm, partner, branch == null ? Set.of() : Set.of(branch),
                Set.of(permission), id + "@xnk.test", "vi");
        return id;
    }
}
