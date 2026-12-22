package vn.xnk.platform.workflow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import vn.xnk.platform.workflow.definition.WorkflowDefinition;
import vn.xnk.platform.workflow.engine.NodeStatus;
import vn.xnk.platform.workflow.engine.RunState;
import vn.xnk.platform.workflow.engine.WorkflowEngine;
import vn.xnk.platform.workflow.engine.WorkflowStateException;

class WorkflowEngineTest {

    private static final Instant T = Instant.parse("2027-01-04T01:00:00Z");

    private final WorkflowEngine engine = new WorkflowEngine();
    private final WorkflowDefinition def = Samples.of(Samples.manual("a"), Samples.booked("b", "a"),
            Samples.manual("docs", "a"), Samples.review("check", "docs", "docs"),
            Samples.manual("join", "b", "check"));

    private NodeStatus status(RunState s, String id) {
        return s.node(id).status();
    }

    @Test
    void startMakesRootReady() {
        RunState s = engine.start(def, T);
        assertThat(status(s, "a")).isEqualTo(NodeStatus.READY);
        assertThat(status(s, "b")).isEqualTo(NodeStatus.WAITING);
    }

    @Test
    void branchesOpenTogetherAndJoinWaitsForBoth() {
        RunState s = engine.complete(def, engine.start(def, T), "a", T);
        assertThat(status(s, "b")).isEqualTo(NodeStatus.READY);
        assertThat(status(s, "docs")).isEqualTo(NodeStatus.READY);
        s = engine.complete(def, s, "b", T);
        assertThat(status(s, "join")).isEqualTo(NodeStatus.WAITING);
        s = engine.complete(def, engine.complete(def, s, "docs", T), "check", T);
        assertThat(status(s, "join")).isEqualTo(NodeStatus.READY);
        assertThat(engine.complete(def, s, "join", T).completed()).isTrue();
    }

    @Test
    void cannotCompleteWaitingNode() {
        assertThatThrownBy(() -> engine.complete(def, engine.start(def, T), "join", T))
                .isInstanceOf(WorkflowStateException.class);
    }

    @Test
    void earlyEventIsRememberedAndAppliedWhenNodeOpens() {
        RunState s = engine.eventSeen(def, engine.start(def, T), "b", T);
        assertThat(status(s, "b")).isEqualTo(NodeStatus.WAITING);
        s = engine.complete(def, s, "a", T.plusSeconds(60));
        assertThat(status(s, "b")).isEqualTo(NodeStatus.DONE);
        assertThat(s.node("b").doneAt()).isEqualTo(T.plusSeconds(60));
    }

    @Test
    void repeatedEventOnDoneNodeChangesNothing() {
        RunState s = engine.eventSeen(def, engine.complete(def, engine.start(def, T), "a", T), "b", T);
        assertThat(engine.eventSeen(def, s, "b", T.plusSeconds(60))).isEqualTo(s);
    }

    @Test
    void rejectReopensTargetAndKeepsParallelBranch() {
        RunState s = engine.complete(def, engine.start(def, T), "a", T);
        s = engine.complete(def, engine.complete(def, s, "b", T), "docs", T);
        s = engine.reject(def, s, "check", T.plusSeconds(60));
        assertThat(status(s, "docs")).isEqualTo(NodeStatus.READY);
        assertThat(s.node("docs").readyAt()).isEqualTo(T.plusSeconds(60));
        assertThat(status(s, "check")).isEqualTo(NodeStatus.WAITING);
        assertThat(status(s, "b")).isEqualTo(NodeStatus.DONE);
    }

    @Test
    void rejectWithoutTargetFails() {
        assertThatThrownBy(() -> engine.reject(def, engine.start(def, T), "a", T))
                .isInstanceOf(WorkflowStateException.class);
    }

    @Test
    void pausedNodeHoldsEventUntilResumed() {
        RunState s = engine.complete(def, engine.start(def, T), "a", T);
        s = engine.pause(s, "b");
        s = engine.eventSeen(def, s, "b", T);
        assertThat(status(s, "b")).isEqualTo(NodeStatus.PAUSED);
        assertThat(status(engine.resume(def, s, "b", T), "b")).isEqualTo(NodeStatus.DONE);
    }

    @Test
    void cancelKeepsDoneNodes() {
        RunState s = engine.cancel(engine.complete(def, engine.start(def, T), "a", T));
        assertThat(status(s, "a")).isEqualTo(NodeStatus.DONE);
        assertThat(status(s, "b")).isEqualTo(NodeStatus.CANCELLED);
        assertThat(status(s, "join")).isEqualTo(NodeStatus.CANCELLED);
    }

    @Test
    void eventOfAFinishedNodeSurvivesARejectUpstream() {
        WorkflowDefinition d = Samples.of(Samples.manual("docs"), Samples.booked("booked", "docs"),
                Samples.review("check", "docs", "booked"));
        RunState s = engine.complete(d, engine.start(d, T), "docs", T);
        s = engine.eventSeen(d, s, "booked", T);

        s = engine.reject(d, s, "check", T);
        s = engine.complete(d, s, "docs", T);

        assertThat(status(s, "booked")).isEqualTo(NodeStatus.DONE);
        assertThat(status(s, "check")).isEqualTo(NodeStatus.READY);
    }
}
