package vn.cvmatch;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import vn.cvmatch.Domain.SkillResult;
import vn.cvmatch.Domain.Status;

@Service
public class AnalysisService {
    static final int MAX_JD = 20_000;
    private static final Logger log = LoggerFactory.getLogger(AnalysisService.class);

    public record Usage(long millis, long inputTokens, long outputTokens, BigDecimal estimatedCostUsd) {}

    public record Analysis(int score, List<SkillResult> skills, List<String> suggestions, Usage usage) {}

    private final PdfTextExtractor extractor;
    private final Scorer scorer;
    private final CvAi ai;
    private final RequirementExtractor requirementExtractor;
    private final BigDecimal inputPrice;
    private final BigDecimal outputPrice;

    public AnalysisService(PdfTextExtractor extractor, Scorer scorer, CvAi ai,
            RequirementExtractor requirementExtractor,
            @Value("${cvmatch.price.input-per-mtok:#{null}}") BigDecimal inputPrice,
            @Value("${cvmatch.price.output-per-mtok:#{null}}") BigDecimal outputPrice) {
        this.extractor = extractor;
        this.scorer = scorer;
        this.ai = ai;
        this.requirementExtractor = requirementExtractor;
        this.inputPrice = inputPrice;
        this.outputPrice = outputPrice;
    }

    public Analysis analyze(byte[] pdf, String jd) {
        if (jd == null || jd.isBlank() || jd.length() > MAX_JD) {
            throw new ApiException(400, "JD_INVALID", "Tin tuyển dụng phải có nội dung và tối đa 20.000 ký tự.");
        }
        long start = System.nanoTime();
        var cv = extractor.extract(pdf);
        var requirements = requirementExtractor.extract(jd);
        var evidence = ai.matchEvidence(requirements.value(), cv);
        var results = scorer.evaluate(requirements.value(), evidence.value(), jd, cv);
        int score = scorer.score(results);
        var suggestions = ai.suggest(results.stream().filter(r -> r.status() != Status.MET).toList(), cv);
        long input = requirements.inputTokens() + evidence.inputTokens() + suggestions.inputTokens();
        long output = requirements.outputTokens() + evidence.outputTokens() + suggestions.outputTokens();
        var usage = new Usage((System.nanoTime() - start) / 1_000_000, input, output, cost(input, output));
        log.info("analysis millis={} inputTokens={} outputTokens={} costUsd={}",
                usage.millis(), input, output, usage.estimatedCostUsd());
        return new Analysis(score, results, suggestions.value(), usage);
    }

    private BigDecimal cost(long input, long output) {
        if (inputPrice == null || outputPrice == null) {
            return null;
        }
        return inputPrice.multiply(BigDecimal.valueOf(input))
                .add(outputPrice.multiply(BigDecimal.valueOf(output)))
                .divide(BigDecimal.valueOf(1_000_000), 6, RoundingMode.HALF_UP);
    }
}
