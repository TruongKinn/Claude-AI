package vn.xnk.platform.workflow.engine;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/** Trạng thái bất biến của một lần chạy quy trình. */
public record RunState(Map<String, NodeState> nodes) {

    public RunState {
        nodes = Collections.unmodifiableMap(new LinkedHashMap<>(nodes));
    }

    public NodeState node(String id) {
        return nodes.get(id);
    }

    public boolean completed() {
        return nodes.values().stream().allMatch(n -> n.status() == NodeStatus.DONE);
    }
}
