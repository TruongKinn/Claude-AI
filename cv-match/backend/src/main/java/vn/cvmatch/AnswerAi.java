package vn.cvmatch;

import java.util.List;

public interface AnswerAi {
    record RawClaim(String text, String passageId, String quote) {}

    CvAi.AiResult<List<RawClaim>> answer(String question, List<JobIndex.Passage> passages);
}
