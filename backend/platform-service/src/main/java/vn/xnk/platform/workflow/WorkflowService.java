package vn.xnk.platform.workflow;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.notification.Notification;
import vn.xnk.platform.notification.NotificationRepository;
import vn.xnk.platform.notification.RecipientDirectory;
import vn.xnk.platform.notification.RecipientDirectory.Recipient;
import vn.xnk.platform.workflow.definition.CalendarType;
import vn.xnk.platform.workflow.definition.DefinitionValidator;
import vn.xnk.platform.workflow.definition.NodeDef;
import vn.xnk.platform.workflow.definition.NodeType;
import vn.xnk.platform.workflow.definition.WorkflowDefinition;
import vn.xnk.platform.workflow.engine.NodeState;
import vn.xnk.platform.workflow.engine.NodeStatus;
import vn.xnk.platform.workflow.engine.RunState;
import vn.xnk.platform.workflow.engine.WorkflowEngine;
import vn.xnk.platform.workflow.engine.WorkflowStateException;
import vn.xnk.platform.workflow.sla.BusinessCalendar;
import vn.xnk.platform.workflow.sla.SlaCalculator;

/**
 * Chạy quy trình cho từng đơn hàng. Mọi thay đổi trạng thái đi qua {@link #apply}: khóa dòng instance
 * ({@code FOR UPDATE}) để hai nhánh song song hoàn thành cùng lúc không mở điểm gộp hai lần.
 */
@Service
public class WorkflowService {

    /** Chi nhánh phụ trách một thị trường của một lần chạy. */
    public record MarketBranch(UUID id, String timezone) {
    }

    public record NodeView(String id, String name, String market, String type, String permission,
            List<String> after, String status, String slaState, List<String> assignees, List<String> nextAssignees,
            Instant readyAt, Instant dueAt, Instant doneAt, Long elapsedSeconds, Long remainingSeconds,
            boolean canAct, boolean canReject) {
    }

    public record InstanceView(UUID id, String key, Integer version, UUID orderId, String orderNo, String status,
            List<NodeView> nodes) {
    }

    public enum Action {
        COMPLETE, REJECT, PAUSE, RESUME
    }

    private record Instance(UUID id, UUID definitionId, UUID orderId, String orderNo, UUID branchId, String status,
            Map<String, MarketBranch> branches) {
    }

    private record Timing(Instant dueAt, Instant pausedAt, long pausedSeconds, Instant warnedAt, Instant overdueAt) {
        static final Timing NONE = new Timing(null, null, 0, null, null);
    }

    private static final TypeReference<Map<String, String>> VARIABLES = new TypeReference<>() {
    };

    private static final TypeReference<Map<String, MarketBranch>> BRANCHES = new TypeReference<>() {
    };

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final DefinitionService definitions;
    private final MasterRefClient master;
    private final RecipientDirectory directory;
    private final NotificationRepository notifications;
    private final WorkflowEngine engine = new WorkflowEngine();

    public WorkflowService(JdbcTemplate jdbc, ObjectMapper json, DefinitionService definitions,
            MasterRefClient master, RecipientDirectory directory, NotificationRepository notifications) {
        this.jdbc = jdbc;
        this.json = json;
        this.definitions = definitions;
        this.master = master;
        this.directory = directory;
        this.notifications = notifications;
    }

    /** Tạo lần chạy cho đơn mới nếu có định nghĩa khớp chiều giao dịch và nước đối tác. */
    @Transactional
    public void createForOrder(UUID orderId, String orderNo, UUID partnerId, UUID branchId, String direction,
            Instant occurredAt) {
        lockOrder(orderId);
        if (instanceByOrder(orderId).isPresent()) {
            return;
        }
        String country = master.partnerCountry(partnerId);
        var published = definitions.latestPublished(direction, country);
        // Đơn tạo trước lần công bố đầu (đọc lại topic khi mới bật) không chạy quy trình.
        if (published.isEmpty() || occurredAt.isBefore(definitions.firstPublishedAt(direction, country))) {
            forgetPending(orderId);
            return;
        }
        WorkflowDefinition def = published.get().definition();
        List<MasterRefClient.BranchRef> known = master.branches();
        Map<String, MarketBranch> markets = new LinkedHashMap<>();
        MarketBranch home = known.stream().filter(b -> b.id().equals(branchId)).findFirst()
                .map(b -> new MarketBranch(b.id(), b.timezone()))
                .orElseThrow(() -> new IllegalStateException("Không thấy chi nhánh của đơn: " + branchId));
        markets.put(DefinitionValidator.HOME_MARKET, home);
        def.branches().forEach((market, code) -> markets.put(market, known.stream()
                .filter(b -> b.code().equals(code)).findFirst()
                .map(b -> new MarketBranch(b.id(), b.timezone()))
                .orElseThrow(() -> new IllegalStateException("Không thấy chi nhánh " + code))));

        UUID id = Ids.newUuidV7();
        int inserted = jdbc.update("""
                INSERT INTO platform.workflow_instance
                    (id, definition_id, order_id, order_no, branch_id, status, branches, created_at)
                VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?::jsonb, ?) ON CONFLICT (order_id) DO NOTHING
                """, id, published.get().id(), orderId, orderNo, branchId, json.writeValueAsString(markets),
                Timestamp.from(Instant.now()));
        if (inserted == 0) {
            return;
        }
        def.nodes().forEach(n -> jdbc.update(
                "INSERT INTO platform.workflow_node (instance_id, node_id, status) VALUES (?, ?, 'WAITING')",
                id, n.id()));
        apply(id, (d, s) -> engine.start(d, Instant.now()), null, null);
        jdbc.query("SELECT event_type, payload::text AS payload FROM platform.workflow_pending_event "
                        + "WHERE order_id = ? ORDER BY id",
                (rs, n) -> Map.entry(rs.getString("event_type"), json.readValue(rs.getString("payload"), VARIABLES)),
                orderId).forEach(e -> applyEvent(id, e.getKey(), e.getValue()));
        forgetPending(orderId);
    }

    /**
     * Sự kiện nghiệp vụ của một đơn: báo cho mọi bước EVENT khớp. Đơn chưa có lần chạy (hai topic không giữ
     * thứ tự với nhau) thì cất sự kiện, áp ngay khi lần chạy được tạo.
     */
    @Transactional
    public void onOrderEvent(UUID orderId, String eventType, Map<String, String> payload) {
        lockOrder(orderId);
        var instance = instanceByOrder(orderId);
        if (instance.isEmpty()) {
            jdbc.update("INSERT INTO platform.workflow_pending_event (id, order_id, event_type, payload, received_at) "
                            + "VALUES (?, ?, ?, ?::jsonb, ?)", Ids.newUuidV7(), orderId, eventType,
                    json.writeValueAsString(payload), Timestamp.from(Instant.now()));
            return;
        }
        instance.filter(i -> "ACTIVE".equals(i.status())).ifPresent(i -> applyEvent(i.id(), eventType, payload));
    }

    private void applyEvent(UUID instanceId, String eventType, Map<String, String> payload) {
        apply(instanceId, (def, state) -> {
            RunState next = state;
            for (NodeDef n : def.nodes()) {
                if (n.type() == NodeType.EVENT && eventType.equals(n.event()) && n.when().entrySet().stream()
                        .allMatch(w -> Objects.equals(payload.get(w.getKey()), w.getValue()))) {
                    next = engine.eventSeen(def, next, n.id(), Instant.now());
                }
            }
            return next;
        }, null, null);
    }

    /** Khóa theo đơn đến hết transaction: hai topic được đọc song song. */
    private void lockOrder(UUID orderId) {
        jdbc.query("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> {
        }, orderId.toString());
    }

    private void forgetPending(UUID orderId) {
        jdbc.update("DELETE FROM platform.workflow_pending_event WHERE order_id = ?", orderId);
    }

    @Transactional
    public void cancelForOrder(UUID orderId, String reason) {
        instanceByOrder(orderId).filter(i -> "ACTIVE".equals(i.status())).ifPresent(i -> {
            apply(i.id(), (def, state) -> engine.cancel(state), null, reason);
            jdbc.update("UPDATE platform.workflow_instance SET status = 'CANCELLED' WHERE id = ?", i.id());
        });
    }

    /** Thao tác của người dùng trên một bước. Đòi đúng quyền của bước và phạm vi chi nhánh phụ trách. */
    @Transactional
    public InstanceView act(UUID instanceId, String nodeId, Action action, String reason, AccessContext ctx) {
        Instance instance = visible(instanceId, ctx);
        WorkflowDefinition def = definitions.get(instance.definitionId()).definition();
        NodeDef node = def.node(nodeId);
        if (node == null) {
            throw new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy bước");
        }
        if (!mayAct(node, instance, ctx)) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Bạn không phụ trách bước này");
        }
        if (action == Action.COMPLETE && node.type() == NodeType.EVENT) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "Bước này tự hoàn thành theo sự kiện nghiệp vụ");
        }
        boolean needsReason = action == Action.REJECT || action == Action.PAUSE;
        if (needsReason && (reason == null || reason.isBlank() || reason.length() > 500)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("reason", "Cần nêu lý do (tối đa 500 ký tự)");
        }
        try {
            apply(instanceId, (d, s) -> switch (action) {
                case COMPLETE -> engine.complete(d, s, nodeId, Instant.now());
                case REJECT -> engine.reject(d, s, nodeId, Instant.now());
                case PAUSE -> engine.pause(s, nodeId);
                case RESUME -> engine.resume(d, s, nodeId, Instant.now());
            }, ctx.userId(), needsReason ? reason : null);
        } catch (WorkflowStateException ex) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION, ex.getMessage());
        }
        return view(instanceId, ctx);
    }

    @Transactional(readOnly = true)
    public List<InstanceView> findByOrder(UUID orderId, AccessContext ctx) {
        return instanceByOrder(orderId).filter(i -> canSee(i, ctx)).map(i -> List.of(view(i.id(), ctx)))
                .orElse(List.of());
    }

    @Transactional(readOnly = true)
    public InstanceView view(UUID instanceId, AccessContext ctx) {
        Instance instance = visible(instanceId, ctx);
        var published = definitions.get(instance.definitionId());
        WorkflowDefinition def = published.definition();
        RunState state = state(instanceId);
        Map<String, Timing> timings = timings(instanceId);
        Map<String, List<String>> assignees = new LinkedHashMap<>();
        def.nodes().forEach(n -> assignees.put(n.id(), directory
                .internalWith(n.permission(), branchOf(n, instance).id(), true).stream()
                .map(Recipient::email).filter(Objects::nonNull).sorted().toList()));
        Instant now = Instant.now();
        List<NodeView> nodes = def.nodes().stream().map(n -> {
            NodeState s = state.node(n.id());
            Timing t = timings.get(n.id());
            CalendarType type = n.sla() == null ? CalendarType.CALENDAR : n.sla().calendar();
            BusinessCalendar cal = calendarOf(n, instance);
            Instant end = s.doneAt() != null ? s.doneAt() : t.pausedAt() != null ? t.pausedAt() : now;
            Long elapsed = s.readyAt() == null || s.status() == NodeStatus.CANCELLED ? null
                    : Math.max(0, SlaCalculator.between(s.readyAt(), end, type, cal).toSeconds() - t.pausedSeconds());
            Long remaining = t.dueAt() == null || s.doneAt() != null ? null
                    : SlaCalculator.between(end, t.dueAt(), type, cal).toSeconds();
            String slaState = "NONE";
            if (t.dueAt() != null && s.status() != NodeStatus.CANCELLED) {
                if (end.isAfter(t.dueAt())) {
                    slaState = "OVERDUE";
                } else if (remaining != null && remaining <= n.sla().warnBeforeHours() * 3600L) {
                    slaState = "WARNING";
                } else {
                    slaState = "ON_TRACK";
                }
            }
            List<String> next = def.nodes().stream().filter(o -> o.after().contains(n.id()))
                    .flatMap(o -> assignees.get(o.id()).stream()).distinct().sorted().toList();
            boolean canAct = "ACTIVE".equals(instance.status()) && mayAct(n, instance, ctx)
                    && (s.status() == NodeStatus.READY || s.status() == NodeStatus.PAUSED);
            return new NodeView(n.id(), n.name(), n.market(), n.type().name(), n.permission(), n.after(),
                    s.status().name(), slaState, assignees.get(n.id()), next, s.readyAt(), t.dueAt(), s.doneAt(),
                    elapsed, remaining, canAct, n.onReject() != null);
        }).toList();
        return new InstanceView(instance.id(), def.key(), published.version(), instance.orderId(),
                instance.orderNo(), instance.status(), nodes);
    }

    /** Khóa instance, áp thay đổi, tính lại hạn SLA, ghi lịch sử. Gọi trong transaction. */
    private void apply(UUID instanceId, BiFunction<WorkflowDefinition, RunState, RunState> change, UUID actor,
            String reason) {
        Instance instance = load("WHERE id = ? FOR UPDATE", instanceId).orElseThrow();
        WorkflowDefinition def = definitions.get(instance.definitionId()).definition();
        RunState before = state(instanceId);
        Map<String, Timing> timings = timings(instanceId);
        RunState after = change.apply(def, before);
        Instant now = Instant.now();
        for (NodeDef n : def.nodes()) {
            NodeState old = before.node(n.id());
            NodeState next = after.node(n.id());
            if (old.equals(next)) {
                continue;
            }
            Timing t = timing(n, instance, old, next, timings.get(n.id()), now);
            jdbc.update("""
                    UPDATE platform.workflow_node SET status = ?, ready_at = ?, done_at = ?, event_seen_at = ?,
                        due_at = ?, paused_at = ?, paused_seconds = ?, warned_at = ?, overdue_at = ?
                    WHERE instance_id = ? AND node_id = ?
                    """, next.status().name(), ts(next.readyAt()), ts(next.doneAt()), ts(next.eventSeenAt()),
                    ts(t.dueAt()), ts(t.pausedAt()), t.pausedSeconds(), ts(t.warnedAt()), ts(t.overdueAt()),
                    instanceId, n.id());
            if (old.status() != next.status()) {
                jdbc.update("INSERT INTO platform.workflow_history (instance_id, node_id, status, actor, reason, at) "
                                + "VALUES (?, ?, ?, ?, ?, ?)",
                        instanceId, n.id(), next.status().name(), actor, reason, ts(now));
            }
            if (n.type() == NodeType.MANUAL && next.status() == NodeStatus.READY
                    && old.status() != NodeStatus.READY && old.status() != NodeStatus.PAUSED) {
                notifyReady(n, instance, now);
            }
        }
        if (after.completed()) {
            jdbc.update("UPDATE platform.workflow_instance SET status = 'COMPLETED' WHERE id = ?", instanceId);
        }
    }

    /** Người phụ trách ở chi nhánh kia không thấy đơn trong danh sách, nên thông báo là đường vào việc của họ. */
    private void notifyReady(NodeDef node, Instance instance, Instant now) {
        UUID eventId = Ids.newUuidV7();
        String order = instance.orderNo() == null ? instance.orderId().toString() : instance.orderNo();
        directory.internalWith(node.permission(), branchOf(node, instance).id(), true)
                .forEach(r -> notifications.save(new Notification(Ids.newUuidV7(), r.userId(), "workflow.task_ready",
                        "Đến lượt bạn: " + node.name(), "Đơn " + order + " — bước \"" + node.name() + "\"",
                        "/orders/" + instance.orderId() + "/workflow", eventId, now)));
    }

    private Timing timing(NodeDef n, Instance instance, NodeState old, NodeState next, Timing t, Instant now) {
        if (next.status() == NodeStatus.WAITING) {
            return Timing.NONE;
        }
        if (n.sla() == null || next.status() == NodeStatus.CANCELLED) {
            return t;
        }
        BusinessCalendar cal = calendarOf(n, instance);
        boolean opened = next.readyAt() != null && !next.readyAt().equals(old.readyAt());
        if (opened) {
            t = new Timing(SlaCalculator.dueAt(next.readyAt(), n.sla(), cal, Duration.ZERO), null, 0, null, null);
        }
        if (next.status() == NodeStatus.PAUSED && t.pausedAt() == null) {
            return new Timing(t.dueAt(), now, t.pausedSeconds(), t.warnedAt(), t.overdueAt());
        }
        if (next.status() != NodeStatus.PAUSED && t.pausedAt() != null) {
            long paused = t.pausedSeconds()
                    + SlaCalculator.between(t.pausedAt(), now, n.sla().calendar(), cal).toSeconds();
            return new Timing(SlaCalculator.dueAt(next.readyAt(), n.sla(), cal, Duration.ofSeconds(paused)), null,
                    paused, t.warnedAt(), t.overdueAt());
        }
        return t;
    }

    private Instance visible(UUID instanceId, AccessContext ctx) {
        return load("WHERE id = ?", instanceId).filter(i -> canSee(i, ctx))
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy quy trình"));
    }

    private static boolean canSee(Instance i, AccessContext ctx) {
        Set<UUID> mine = ctx.branchIds();
        return ctx.realm() == Realm.INTERNAL && i.branches().values().stream().anyMatch(b -> mine.contains(b.id()));
    }

    private static boolean mayAct(NodeDef node, Instance instance, AccessContext ctx) {
        return ctx.realm() == Realm.INTERNAL && ctx.hasPermission(node.permission())
                && ctx.branchIds().contains(branchOf(node, instance).id());
    }

    private static MarketBranch branchOf(NodeDef node, Instance instance) {
        return instance.branches().getOrDefault(node.market(),
                instance.branches().get(DefinitionValidator.HOME_MARKET));
    }

    private BusinessCalendar calendarOf(NodeDef node, Instance instance) {
        return definitions.calendar(node.market(), ZoneId.of(branchOf(node, instance).timezone()));
    }

    private Optional<Instance> instanceByOrder(UUID orderId) {
        return load("WHERE order_id = ?", orderId);
    }

    private Optional<Instance> load(String where, UUID key) {
        return jdbc.query("SELECT * FROM platform.workflow_instance " + where,
                (rs, n) -> new Instance(rs.getObject("id", UUID.class), rs.getObject("definition_id", UUID.class),
                        rs.getObject("order_id", UUID.class), rs.getString("order_no"),
                        rs.getObject("branch_id", UUID.class), rs.getString("status"),
                        json.readValue(rs.getString("branches"), BRANCHES)),
                key).stream().findFirst();
    }

    private RunState state(UUID instanceId) {
        Map<String, NodeState> nodes = new LinkedHashMap<>();
        jdbc.query("SELECT * FROM platform.workflow_node WHERE instance_id = ?", rs -> {
            String id = rs.getString("node_id");
            nodes.put(id, new NodeState(id, NodeStatus.valueOf(rs.getString("status")),
                    instant(rs.getTimestamp("ready_at")), instant(rs.getTimestamp("done_at")),
                    instant(rs.getTimestamp("event_seen_at"))));
        }, instanceId);
        return new RunState(nodes);
    }

    private Map<String, Timing> timings(UUID instanceId) {
        Map<String, Timing> result = new LinkedHashMap<>();
        jdbc.query("SELECT * FROM platform.workflow_node WHERE instance_id = ?", rs -> {
            result.put(rs.getString("node_id"), new Timing(instant(rs.getTimestamp("due_at")),
                    instant(rs.getTimestamp("paused_at")), rs.getLong("paused_seconds"),
                    instant(rs.getTimestamp("warned_at")), instant(rs.getTimestamp("overdue_at"))));
        }, instanceId);
        return result;
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }

    private static Timestamp ts(Instant i) {
        return i == null ? null : Timestamp.from(i);
    }
}
