package vn.cvmatch;

import java.util.HashSet;
import java.util.List;
import java.util.stream.Stream;
import vn.cvmatch.Domain.SkillResult;
import vn.cvmatch.Domain.Status;

final class EvalMetrics {
    private EvalMetrics() {}

    record Expected(String skill, List<String> aliases, boolean present) {}

    record Metrics(double requirementRecall, double requirementPrecision, double verdictAccuracy) {}

    static Metrics of(List<Expected> expected, List<SkillResult> actual) {
        var used = new HashSet<SkillResult>();
        int matched = 0;
        int correct = 0;
        for (var item : expected) {
            var names = Stream.concat(Stream.of(item.skill()),
                            item.aliases() == null ? Stream.<String>empty() : item.aliases().stream())
                    .map(QuoteVerifier::normalize).toList();
            var hit = actual.stream()
                    .filter(a -> !used.contains(a) && names.contains(QuoteVerifier.normalize(a.skill())))
                    .findFirst();
            if (hit.isPresent()) {
                used.add(hit.get());
                matched++;
                if (item.present() == (hit.get().status() == Status.MET)) {
                    correct++;
                }
            }
        }
        return new Metrics(ratio(matched, expected.size()), ratio(matched, actual.size()), ratio(correct, matched));
    }

    private static double ratio(int part, int whole) {
        return whole == 0 ? 0 : (double) part / whole;
    }
}
