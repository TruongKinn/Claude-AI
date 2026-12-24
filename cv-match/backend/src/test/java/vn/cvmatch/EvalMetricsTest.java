package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.List;
import org.junit.jupiter.api.Test;
import vn.cvmatch.Domain.Importance;
import vn.cvmatch.Domain.SkillResult;
import vn.cvmatch.Domain.Status;
import vn.cvmatch.EvalMetrics.Expected;

class EvalMetricsTest {
    private static SkillResult found(String skill, Status status) {
        return new SkillResult(skill, Importance.MUST, status, "q", null);
    }

    @Test void computesRecallPrecisionAndVerdictAccuracy() {
        var metrics = EvalMetrics.of(
                List.of(new Expected("Java", List.of(), true), new Expected("Kubernetes", List.of("K8s"), false),
                        new Expected("Kafka", List.of(), true), new Expected("SQL", null, true)),
                List.of(found("java", Status.MET), found("k8s", Status.MET), found("Scrum", Status.MISSING)));
        assertThat(metrics.requirementRecall()).isEqualTo(0.5);
        assertThat(metrics.requirementPrecision()).isCloseTo(0.667, within(0.001));
        assertThat(metrics.verdictAccuracy()).isEqualTo(0.5);
    }
}
