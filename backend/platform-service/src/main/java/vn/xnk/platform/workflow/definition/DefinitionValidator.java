package vn.xnk.platform.workflow.definition;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Kiểm định nghĩa quy trình trước khi lưu hoặc công bố. Không phụ thuộc hạ tầng. */
public class DefinitionValidator {

    public static final String HOME_MARKET = "VN";
    private static final Set<String> EVENTS = Set.of("order.approved", "shipment.status_changed");
    private static final Pattern NODE_ID = Pattern.compile("[a-z0-9_]{1,40}");
    private static final Pattern COUNTRY = Pattern.compile("[A-Z]{2}");

    public record Problem(String nodeId, String code) {
    }

    private final Set<String> permissions;

    public DefinitionValidator(Set<String> permissions) {
        this.permissions = Set.copyOf(permissions);
    }

    public List<Problem> validate(WorkflowDefinition d) {
        List<Problem> problems = new ArrayList<>();
        if (blank(d.key()) || d.key().length() > 64 || d.trigger() == null || blank(d.trigger().direction())
                || blank(d.trigger().partnerCountry()) || d.nodes().isEmpty() || d.nodes().size() > 100) {
            problems.add(new Problem(null, "INVALID_FIELD"));
            return problems;
        }
        Map<String, NodeDef> byId = new HashMap<>();
        for (NodeDef n : d.nodes()) {
            if (n.id() == null || !NODE_ID.matcher(n.id()).matches() || blank(n.name()) || n.market() == null
                    || !COUNTRY.matcher(n.market()).matches() || n.type() == null || blank(n.permission())
                    || (n.sla() != null && n.sla().calendar() == null)) {
                problems.add(new Problem(n.id(), "INVALID_FIELD"));
            } else if (byId.put(n.id(), n) != null) {
                problems.add(new Problem(n.id(), "DUPLICATE_ID"));
            }
        }
        if (!problems.isEmpty()) {
            return problems;
        }
        for (NodeDef n : d.nodes()) {
            if (!byId.keySet().containsAll(n.after())) {
                problems.add(new Problem(n.id(), "UNKNOWN_AFTER"));
            }
            if (!permissions.contains(n.permission())) {
                problems.add(new Problem(n.id(), "UNKNOWN_PERMISSION"));
            }
            if (n.type() == NodeType.EVENT && (n.event() == null || !EVENTS.contains(n.event()))) {
                problems.add(new Problem(n.id(), "UNSUPPORTED_EVENT"));
            }
            SlaDef sla = n.sla();
            if (sla != null && (sla.hours() <= 0 || sla.hours() > 2000 || sla.warnBeforeHours() < 0
                    || sla.warnBeforeHours() >= sla.hours())) {
                problems.add(new Problem(n.id(), "BAD_SLA"));
            }
            if (!HOME_MARKET.equals(n.market()) && blank(d.branches().get(n.market()))) {
                problems.add(new Problem(n.id(), "MISSING_BRANCH"));
            }
            // Bước EVENT không mở lại được: sự kiện nghiệp vụ không phát lại.
            if (n.onReject() != null && (!ancestors(n, byId).contains(n.onReject())
                    || byId.get(n.onReject()).type() == NodeType.EVENT)) {
                problems.add(new Problem(n.id(), "BAD_ON_REJECT"));
            }
        }
        for (NodeDef n : d.nodes()) {
            if (ancestors(n, byId).contains(n.id())) {
                problems.add(new Problem(n.id(), "CYCLE"));
                break;
            }
        }
        return problems;
    }

    private static Set<String> ancestors(NodeDef node, Map<String, NodeDef> byId) {
        Set<String> seen = new HashSet<>();
        Deque<String> todo = new ArrayDeque<>(node.after());
        while (!todo.isEmpty()) {
            String id = todo.pop();
            NodeDef n = byId.get(id);
            if (n != null && seen.add(id)) {
                todo.addAll(n.after());
            }
        }
        return seen;
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}
