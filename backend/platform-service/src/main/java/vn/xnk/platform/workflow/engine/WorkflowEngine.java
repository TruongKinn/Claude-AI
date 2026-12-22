package vn.xnk.platform.workflow.engine;

import java.time.Instant;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import vn.xnk.platform.workflow.definition.NodeDef;
import vn.xnk.platform.workflow.definition.NodeType;
import vn.xnk.platform.workflow.definition.WorkflowDefinition;

/** Chuyển trạng thái các bước. Hàm thuần: nhận trạng thái, trả trạng thái mới; không đọc ghi gì. */
public class WorkflowEngine {

    public RunState start(WorkflowDefinition d, Instant now) {
        Map<String, NodeState> nodes = new LinkedHashMap<>();
        d.nodes().forEach(n -> nodes.put(n.id(), waiting(n.id(), null)));
        return promote(d, nodes, now);
    }

    public RunState complete(WorkflowDefinition d, RunState s, String id, Instant now) {
        NodeState n = require(s, id, NodeStatus.READY);
        Map<String, NodeState> nodes = copy(s);
        nodes.put(id, done(n, now));
        return promote(d, nodes, now);
    }

    /** Sự kiện của bước EVENT. Đến sớm thì ghi nhớ; bước đã xong thì bỏ qua. */
    public RunState eventSeen(WorkflowDefinition d, RunState s, String id, Instant now) {
        NodeState n = s.node(id);
        if (n.status() == NodeStatus.READY) {
            // Ghi nhớ cả khi hoàn thành ngay: bước bị mở lại do trả lại ở thượng nguồn sẽ không có sự kiện lần hai.
            Map<String, NodeState> nodes = copy(s);
            nodes.put(id, new NodeState(id, n.status(), n.readyAt(), n.doneAt(), now));
            return complete(d, new RunState(nodes), id, now);
        }
        if ((n.status() == NodeStatus.WAITING || n.status() == NodeStatus.PAUSED) && n.eventSeenAt() == null) {
            Map<String, NodeState> nodes = copy(s);
            nodes.put(id, new NodeState(id, n.status(), n.readyAt(), n.doneAt(), now));
            return new RunState(nodes);
        }
        return s;
    }

    /** Trả lại: mở lại bước {@code onReject} và đưa mọi bước sau nó về chờ. Nhánh song song khác giữ nguyên. */
    public RunState reject(WorkflowDefinition d, RunState s, String id, Instant now) {
        require(s, id, NodeStatus.READY);
        String target = d.node(id).onReject();
        if (target == null) {
            throw new WorkflowStateException("Bước này không cho phép trả lại");
        }
        Set<String> reset = new HashSet<>();
        reset.add(target);
        boolean grew = true;
        while (grew) {
            grew = false;
            for (NodeDef n : d.nodes()) {
                if (!reset.contains(n.id()) && n.after().stream().anyMatch(reset::contains)) {
                    grew = reset.add(n.id());
                }
            }
        }
        Map<String, NodeState> nodes = copy(s);
        reset.forEach(r -> nodes.put(r, waiting(r, r.equals(target) ? null : s.node(r).eventSeenAt())));
        return promote(d, nodes, now);
    }

    public RunState pause(RunState s, String id) {
        NodeState n = require(s, id, NodeStatus.READY);
        Map<String, NodeState> nodes = copy(s);
        nodes.put(id, new NodeState(id, NodeStatus.PAUSED, n.readyAt(), null, n.eventSeenAt()));
        return new RunState(nodes);
    }

    public RunState resume(WorkflowDefinition d, RunState s, String id, Instant now) {
        NodeState n = require(s, id, NodeStatus.PAUSED);
        Map<String, NodeState> nodes = copy(s);
        NodeState ready = new NodeState(id, NodeStatus.READY, n.readyAt(), null, n.eventSeenAt());
        nodes.put(id, d.node(id).type() == NodeType.EVENT && n.eventSeenAt() != null ? done(ready, now) : ready);
        return promote(d, nodes, now);
    }

    public RunState cancel(RunState s) {
        Map<String, NodeState> nodes = copy(s);
        nodes.replaceAll((id, n) -> n.status() == NodeStatus.DONE ? n
                : new NodeState(id, NodeStatus.CANCELLED, n.readyAt(), null, n.eventSeenAt()));
        return new RunState(nodes);
    }

    private static RunState promote(WorkflowDefinition d, Map<String, NodeState> nodes, Instant now) {
        boolean changed = true;
        while (changed) {
            changed = false;
            for (NodeDef def : d.nodes()) {
                NodeState n = nodes.get(def.id());
                boolean open = n.status() == NodeStatus.WAITING && def.after().stream()
                        .allMatch(a -> nodes.get(a).status() == NodeStatus.DONE);
                if (!open) {
                    continue;
                }
                NodeState ready = new NodeState(n.id(), NodeStatus.READY, now, null, n.eventSeenAt());
                nodes.put(def.id(),
                        def.type() == NodeType.EVENT && n.eventSeenAt() != null ? done(ready, now) : ready);
                changed = true;
            }
        }
        return new RunState(nodes);
    }

    private static NodeState require(RunState s, String id, NodeStatus status) {
        NodeState n = s.node(id);
        if (n == null || n.status() != status) {
            throw new WorkflowStateException("Bước không ở trạng thái cho phép thao tác này");
        }
        return n;
    }

    private static NodeState waiting(String id, Instant eventSeenAt) {
        return new NodeState(id, NodeStatus.WAITING, null, null, eventSeenAt);
    }

    private static NodeState done(NodeState n, Instant now) {
        return new NodeState(n.id(), NodeStatus.DONE, n.readyAt(), now, n.eventSeenAt());
    }

    private static Map<String, NodeState> copy(RunState s) {
        return new LinkedHashMap<>(s.nodes());
    }
}
