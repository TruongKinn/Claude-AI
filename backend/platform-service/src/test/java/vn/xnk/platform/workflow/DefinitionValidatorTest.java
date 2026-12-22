package vn.xnk.platform.workflow;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import vn.xnk.platform.workflow.definition.CalendarType;
import vn.xnk.platform.workflow.definition.DefinitionValidator;
import vn.xnk.platform.workflow.definition.DefinitionValidator.Problem;
import vn.xnk.platform.workflow.definition.NodeDef;
import vn.xnk.platform.workflow.definition.NodeType;
import vn.xnk.platform.workflow.definition.SlaDef;
import vn.xnk.platform.workflow.definition.WorkflowDefinition;

class DefinitionValidatorTest {

    private final DefinitionValidator validator = new DefinitionValidator(
            Set.of("order:update", "shipment:manage", "document:approve"));

    private List<String> codes(NodeDef... nodes) {
        return validator.validate(Samples.of(nodes)).stream().map(Problem::code).toList();
    }

    @Test
    void validDefinitionHasNoProblem() {
        assertThat(codes(Samples.manual("a"), Samples.booked("b", "a"), Samples.review("c", "a", "b"))).isEmpty();
    }

    @Test
    void duplicateId() {
        assertThat(codes(Samples.manual("a"), Samples.manual("a"))).contains("DUPLICATE_ID");
    }

    @Test
    void unknownAfter() {
        assertThat(codes(Samples.manual("a", "zz"))).containsExactly("UNKNOWN_AFTER");
    }

    @Test
    void cycle() {
        assertThat(codes(Samples.manual("a", "b"), Samples.manual("b", "a"))).contains("CYCLE");
    }

    @Test
    void unknownPermission() {
        NodeDef n = new NodeDef("a", "a", "VN", NodeType.MANUAL, "x:y", List.of(), null, null, null, Samples.SLA);
        assertThat(codes(n)).containsExactly("UNKNOWN_PERMISSION");
    }

    @Test
    void unsupportedEvent() {
        NodeDef n = new NodeDef("a", "a", "VN", NodeType.EVENT, "order:update", List.of(), null, "nope", null,
                Samples.SLA);
        assertThat(codes(n)).containsExactly("UNSUPPORTED_EVENT");
    }

    @Test
    void onRejectMustPointToAncestor() {
        assertThat(codes(Samples.manual("a"), Samples.manual("b"), Samples.review("c", "b", "a")))
                .containsExactly("BAD_ON_REJECT");
    }

    @Test
    void badSla() {
        NodeDef n = new NodeDef("a", "a", "VN", NodeType.MANUAL, "order:update", List.of(), null, null, null,
                new SlaDef(2, CalendarType.BUSINESS, 2));
        assertThat(codes(n)).containsExactly("BAD_SLA");
    }

    @Test
    void foreignMarketNeedsBranch() {
        WorkflowDefinition d = new WorkflowDefinition("t", new WorkflowDefinition.Trigger("EXPORT", "KR"), Map.of(),
                List.of(Samples.manual("a"), Samples.review("c", null, "a")));
        assertThat(validator.validate(d)).containsExactly(new Problem("c", "MISSING_BRANCH"));
    }

    @Test
    void emptyOrIncompleteDefinition() {
        assertThat(codes()).containsExactly("INVALID_FIELD");
        NodeDef n = new NodeDef("A B", "", "VN", null, "order:update", List.of(), null, null, null, null);
        assertThat(codes(n)).containsOnly("INVALID_FIELD");
    }

    @Test
    void onRejectCannotPointToAnEventNode() {
        assertThat(codes(Samples.booked("b"), Samples.review("c", "b", "b"))).containsExactly("BAD_ON_REJECT");
    }
}
