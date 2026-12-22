package vn.xnk.platform.workflow.definition;

import java.util.List;
import java.util.Map;

/** Định nghĩa quy trình (JSON). {@code branches}: thị trường → mã chi nhánh phụ trách (trừ VN là chi nhánh của đơn). */
public record WorkflowDefinition(String key, Trigger trigger, Map<String, String> branches, List<NodeDef> nodes) {

    public record Trigger(String direction, String partnerCountry) {
    }

    public WorkflowDefinition {
        branches = branches == null ? Map.of() : Map.copyOf(branches);
        nodes = nodes == null ? List.of() : List.copyOf(nodes);
    }

    public NodeDef node(String id) {
        return nodes.stream().filter(n -> n.id().equals(id)).findFirst().orElse(null);
    }
}
