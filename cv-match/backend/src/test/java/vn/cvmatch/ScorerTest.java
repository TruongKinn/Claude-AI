package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static vn.cvmatch.Domain.Importance.MUST;
import static vn.cvmatch.Domain.Importance.NICE;

import java.util.List;
import org.junit.jupiter.api.Test;
import vn.cvmatch.Domain.Evidence;
import vn.cvmatch.Domain.Requirement;
import vn.cvmatch.Domain.SkillResult;
import vn.cvmatch.Domain.Status;

class ScorerTest {
    private static final String JD = "Yêu cầu Java. Yêu cầu Kubernetes. Ưu tiên Kafka.";
    private static final String CV = "5 năm Java, có dùng Kafka.";
    private final Scorer scorer = new Scorer();

    private static Requirement java() { return new Requirement("Java", MUST, "Yêu cầu Java"); }

    @Test void weighsMustTwiceAsNice() {
        var results = scorer.evaluate(
                List.of(java(), new Requirement("Kubernetes", MUST, "Yêu cầu Kubernetes"),
                        new Requirement("Kafka", NICE, "Ưu tiên Kafka")),
                List.of(new Evidence("Java", true, "5 năm Java"), new Evidence("Kubernetes", false, null),
                        new Evidence("Kafka", true, "dùng Kafka")),
                JD, CV);
        assertThat(scorer.score(results)).isEqualTo(60);
    }

    @Test void dropsRequirementWithInventedJdQuote() {
        var results = scorer.evaluate(List.of(new Requirement("AWS", MUST, "Yêu cầu AWS")), List.of(), JD, CV);
        assertThat(results).isEmpty();
    }

    @Test void inventedCvQuoteIsUnproven() {
        var results = scorer.evaluate(List.of(java()), List.of(new Evidence("Java", true, "10 năm Java")), JD, CV);
        assertThat(results).singleElement().satisfies(r -> {
            assertThat(r.status()).isEqualTo(Status.UNPROVEN);
            assertThat(r.cvQuote()).isNull();
        });
    }

    @Test void skillWithoutEvidenceIsMissing() {
        assertThat(scorer.evaluate(List.of(java()), List.of(), JD, CV))
                .singleElement().extracting(SkillResult::status).isEqualTo(Status.MISSING);
    }

    @Test void duplicateSkillsCountOnceAndMustWins() {
        var results = scorer.evaluate(
                List.of(new Requirement("java ", NICE, "Yêu cầu Java"), java()), List.of(), JD, CV);
        assertThat(results).singleElement().extracting(SkillResult::importance).isEqualTo(MUST);
    }

    @Test void nothingToScoreIsAnError() {
        assertThatThrownBy(() -> scorer.score(List.of()))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("NO_REQUIREMENTS"));
    }
}
