package vn.cvmatch;

import java.util.List;
import vn.cvmatch.Domain.Evidence;
import vn.cvmatch.Domain.Requirement;
import vn.cvmatch.Domain.SkillResult;

public interface CvAi {
    record AiResult<T>(T value, long inputTokens, long outputTokens) {}

    AiResult<List<Requirement>> extractRequirements(String jd);

    AiResult<List<Evidence>> matchEvidence(List<Requirement> requirements, String cv);

    AiResult<List<String>> suggest(List<SkillResult> gaps, String cv);
}
