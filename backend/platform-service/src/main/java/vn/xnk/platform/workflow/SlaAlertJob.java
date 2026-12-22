package vn.xnk.platform.workflow;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.notification.Notification;
import vn.xnk.platform.notification.NotificationRepository;
import vn.xnk.platform.notification.RecipientDirectory;
import vn.xnk.platform.notification.RecipientDirectory.Recipient;
import vn.xnk.platform.workflow.definition.NodeDef;
import vn.xnk.platform.workflow.sla.SlaCalculator;

/**
 * Cảnh báo SLA: sắp hạn thì báo người phụ trách; quá hạn thì báo thêm người duyệt đơn của chi nhánh. Mỗi mức một
 * lần cho mỗi lần bước mở ra. Chỉ cảnh báo, không chặn bước.
 */
@Component
@ConditionalOnProperty(name = "xnk.workflow.enabled", havingValue = "true")
public class SlaAlertJob {

    private static final String ESCALATION_PERMISSION = "order:approve";

    private record Due(UUID instanceId, String nodeId, Instant dueAt, boolean warned, String orderNo, UUID orderId,
            UUID definitionId, String branches) {
    }

    private final org.springframework.jdbc.core.JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final DefinitionService definitions;
    private final RecipientDirectory directory;
    private final NotificationRepository notifications;

    public SlaAlertJob(org.springframework.jdbc.core.JdbcTemplate jdbc, ObjectMapper json,
            DefinitionService definitions, RecipientDirectory directory, NotificationRepository notifications) {
        this.jdbc = jdbc;
        this.json = json;
        this.definitions = definitions;
        this.directory = directory;
        this.notifications = notifications;
    }

    @Scheduled(fixedDelayString = "${xnk.workflow.alert-interval:PT1M}")
    @SchedulerLock(name = "platform.workflow.sla-alert")
    @Transactional
    public void run() {
        Instant now = Instant.now();
        List<Due> due = jdbc.query("""
                SELECT n.instance_id, n.node_id, n.due_at, n.warned_at, i.order_no, i.order_id, i.definition_id,
                       i.branches::text AS branches
                FROM platform.workflow_node n JOIN platform.workflow_instance i ON i.id = n.instance_id
                WHERE n.status = 'READY' AND n.due_at IS NOT NULL AND n.overdue_at IS NULL AND i.status = 'ACTIVE'
                FOR UPDATE OF n SKIP LOCKED
                """, (rs, i) -> new Due(rs.getObject("instance_id", UUID.class), rs.getString("node_id"),
                rs.getTimestamp("due_at").toInstant(), rs.getTimestamp("warned_at") != null, rs.getString("order_no"),
                rs.getObject("order_id", UUID.class), rs.getObject("definition_id", UUID.class),
                rs.getString("branches")));
        due.forEach(d -> alert(d, now));
    }

    private void alert(Due d, Instant now) {
        NodeDef node = definitions.get(d.definitionId()).definition().node(d.nodeId());
        JsonNode markets = json.readTree(d.branches());
        JsonNode market = markets.has(node.market()) ? markets.get(node.market()) : markets.get("VN");
        UUID branch = UUID.fromString(market.get("id").asString());
        boolean overdue = now.isAfter(d.dueAt());
        if (!overdue) {
            Duration left = SlaCalculator.between(now, d.dueAt(), node.sla().calendar(),
                    definitions.calendar(node.market(), ZoneId.of(market.get("timezone").asString())));
            if (d.warned() || left.compareTo(Duration.ofHours(node.sla().warnBeforeHours())) > 0) {
                return;
            }
        }
        jdbc.update("UPDATE platform.workflow_node SET " + (overdue ? "overdue_at" : "warned_at")
                + " = ? WHERE instance_id = ? AND node_id = ?", Timestamp.from(now), d.instanceId(), d.nodeId());

        Map<UUID, Recipient> recipients = new LinkedHashMap<>();
        directory.internalWith(node.permission(), branch, true).forEach(r -> recipients.put(r.userId(), r));
        if (overdue) {
            directory.internalWith(ESCALATION_PERMISSION, branch, true)
                    .forEach(r -> recipients.putIfAbsent(r.userId(), r));
        }
        UUID eventId = Ids.newUuidV7();
        String type = overdue ? "workflow.sla_overdue" : "workflow.sla_warning";
        String title = overdue ? "Quá hạn: " + node.name() : "Sắp đến hạn: " + node.name();
        String body = "Đơn " + (d.orderNo() == null ? d.orderId() : d.orderNo()) + " — bước \"" + node.name() + "\"";
        recipients.keySet().forEach(userId -> notifications.save(new Notification(Ids.newUuidV7(), userId, type,
                title, body, "/orders/" + d.orderId() + "/workflow", eventId, now)));
    }
}
