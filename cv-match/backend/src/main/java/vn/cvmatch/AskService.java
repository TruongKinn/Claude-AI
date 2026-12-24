package vn.cvmatch;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import vn.cvmatch.JobIndex.Passage;

@Service
public class AskService {
    static final int TOP_K = 6;

    public record Claim(String text, String passageId, String quote, String source) {}

    public record Answer(List<Claim> claims, boolean insufficient) {}

    private final JobIndex index;
    private final AnswerAi ai;
    private final PdfTextExtractor extractor;

    public AskService(JobIndex index, AnswerAi ai, PdfTextExtractor extractor) {
        this.index = index;
        this.ai = ai;
        this.extractor = extractor;
    }

    public Answer ask(String question, byte[] cvPdf) {
        if (question == null || question.isBlank() || question.length() > 1000) {
            throw new ApiException(400, "QUESTION_INVALID", "Câu hỏi phải có nội dung và tối đa 1.000 ký tự.");
        }
        var passages = new ArrayList<>(index.search(question, TOP_K));
        if (passages.isEmpty()) {
            return new Answer(List.of(), true);
        }
        if (cvPdf != null) {
            passages.add(new Passage("cv", null, "CV", extractor.extract(cvPdf)));
        }
        Map<String, Passage> byId = passages.stream().collect(Collectors.toMap(Passage::id, Function.identity()));
        var claims = ai.answer(question, List.copyOf(passages)).value().stream()
                .filter(c -> byId.containsKey(c.passageId())
                        && QuoteVerifier.contains(byId.get(c.passageId()).text(), c.quote()))
                .map(c -> new Claim(c.text(), c.passageId(), c.quote(), byId.get(c.passageId()).title()))
                .toList();
        return new Answer(claims, claims.isEmpty());
    }
}
