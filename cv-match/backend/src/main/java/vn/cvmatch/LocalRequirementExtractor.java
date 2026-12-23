package vn.cvmatch;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import vn.cvmatch.Domain.Importance;
import vn.cvmatch.Domain.Requirement;

public class LocalRequirementExtractor implements RequirementExtractor {
    private final ClassifierClient client;

    public LocalRequirementExtractor(ClassifierClient client) {
        this.client = client;
    }

    @Override
    public CvAi.AiResult<List<Requirement>> extract(String jd) {
        var sentences = Arrays.stream(jd.split("\\R|(?<=[.!?;])\\s+"))
                .map(s -> s.replaceFirst("^\\s*[-*•+]\\s*", "").strip())
                .filter(s -> !s.isEmpty())
                .toList();
        var labels = client.classify(sentences);
        var requirements = new ArrayList<Requirement>();
        for (int i = 0; i < sentences.size(); i++) {
            if (!"OTHER".equals(labels.get(i))) {
                requirements.add(new Requirement(sentences.get(i), Importance.valueOf(labels.get(i)), sentences.get(i)));
            }
        }
        return new CvAi.AiResult<>(requirements, 0, 0);
    }
}
