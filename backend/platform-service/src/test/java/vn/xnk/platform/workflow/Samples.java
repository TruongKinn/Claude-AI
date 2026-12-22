package vn.xnk.platform.workflow;

import java.util.List;
import java.util.Map;
import vn.xnk.platform.workflow.definition.CalendarType;
import vn.xnk.platform.workflow.definition.NodeDef;
import vn.xnk.platform.workflow.definition.NodeType;
import vn.xnk.platform.workflow.definition.SlaDef;
import vn.xnk.platform.workflow.definition.WorkflowDefinition;

final class Samples {

    static final SlaDef SLA = new SlaDef(8, CalendarType.BUSINESS, 2);

    private Samples() {
    }

    static NodeDef manual(String id, String... after) {
        return new NodeDef(id, id, "VN", NodeType.MANUAL, "order:update", List.of(after), null, null, null, SLA);
    }

    static NodeDef booked(String id, String... after) {
        return new NodeDef(id, id, "VN", NodeType.EVENT, "shipment:manage", List.of(after), null,
                "shipment.status_changed", Map.of("toStatus", "BOOKED"), SLA);
    }

    static NodeDef review(String id, String onReject, String... after) {
        return new NodeDef(id, id, "KR", NodeType.MANUAL, "document:approve", List.of(after), onReject, null, null,
                SLA);
    }

    static WorkflowDefinition of(NodeDef... nodes) {
        return new WorkflowDefinition("t", new WorkflowDefinition.Trigger("EXPORT", "KR"), Map.of("KR", "BUSAN"),
                List.of(nodes));
    }
}
