package vn.xnk.platform.workflow.definition;

import java.util.List;
import java.util.Map;

public record NodeDef(String id, String name, String market, NodeType type, String permission, List<String> after,
        String onReject, String event, Map<String, String> when, SlaDef sla) {

    public NodeDef {
        after = after == null ? List.of() : List.copyOf(after);
        when = when == null ? Map.of() : Map.copyOf(when);
    }
}
