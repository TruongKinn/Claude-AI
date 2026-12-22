package vn.xnk.platform.workflow.engine;

import java.time.Instant;

public record NodeState(String id, NodeStatus status, Instant readyAt, Instant doneAt, Instant eventSeenAt) {
}
