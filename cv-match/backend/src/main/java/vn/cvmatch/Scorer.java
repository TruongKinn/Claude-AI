package vn.cvmatch;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import vn.cvmatch.Domain.Evidence;
import vn.cvmatch.Domain.Importance;
import vn.cvmatch.Domain.Requirement;
import vn.cvmatch.Domain.SkillResult;
import vn.cvmatch.Domain.Status;

@Component
public class Scorer {
    public List<SkillResult> evaluate(List<Requirement> requirements, List<Evidence> evidence, String jd, String cv) {
        var proofs = evidence.stream().collect(Collectors.toMap(
                e -> QuoteVerifier.normalize(e.skill()), e -> e, (a, b) -> proves(a, cv) ? a : b));
        var unique = new LinkedHashMap<String, Requirement>();
        for (var requirement : requirements) {
            if (!QuoteVerifier.contains(jd, requirement.jdQuote())) {
                continue;
            }
            unique.merge(QuoteVerifier.normalize(requirement.skill()), requirement,
                    (old, next) -> old.importance() == Importance.MUST ? old : next);
        }
        return unique.entrySet().stream().map(entry -> {
            var requirement = entry.getValue();
            var proof = proofs.get(entry.getKey());
            var status = proof == null || !proof.present() ? Status.MISSING
                    : proves(proof, cv) ? Status.MET : Status.UNPROVEN;
            return new SkillResult(requirement.skill().strip(), requirement.importance(), status,
                    requirement.jdQuote(), status == Status.MET ? proof.cvQuote() : null);
        }).toList();
    }

    public int score(List<SkillResult> results) {
        if (results.isEmpty()) {
            throw new ApiException(422, "NO_REQUIREMENTS", "Tin không đủ thông tin để chấm: không tìm được yêu cầu nào.");
        }
        int total = results.stream().mapToInt(Scorer::weight).sum();
        int met = results.stream().filter(r -> r.status() == Status.MET).mapToInt(Scorer::weight).sum();
        return Math.round(met * 100f / total);
    }

    private static boolean proves(Evidence evidence, String cv) {
        return evidence.present() && QuoteVerifier.contains(cv, evidence.cvQuote());
    }

    private static int weight(SkillResult result) {
        return result.importance() == Importance.MUST ? 2 : 1;
    }
}
