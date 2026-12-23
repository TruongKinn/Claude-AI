package vn.cvmatch;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import vn.cvmatch.Domain.Status;

/** Gọi AI thật, tốn tiền: chạy tay bằng lệnh trong README. */
@Tag("eval")
@SpringBootTest
class EvalRunner {
    @Autowired CvAi ai;
    @Autowired Scorer scorer;
    @Autowired RequirementExtractor extractor;

    @Test void run() {
        double recall = 0;
        double precision = 0;
        double accuracy = 0;
        long input = 0;
        long output = 0;
        long start = System.nanoTime();
        var cases = EvalCase.loadAll();
        for (var c : cases) {
            var requirements = extractor.extract(c.jd());
            var evidence = ai.matchEvidence(requirements.value(), c.cv());
            var results = scorer.evaluate(requirements.value(), evidence.value(), c.jd(), c.cv());
            var m = EvalMetrics.of(c.expected(), results);
            System.out.printf("%s recall=%.2f precision=%.2f accuracy=%.2f met=%d/%d%n", c.name(),
                    m.requirementRecall(), m.requirementPrecision(), m.verdictAccuracy(),
                    results.stream().filter(r -> r.status() == Status.MET).count(), results.size());
            recall += m.requirementRecall();
            precision += m.requirementPrecision();
            accuracy += m.verdictAccuracy();
            input += requirements.inputTokens() + evidence.inputTokens();
            output += requirements.outputTokens() + evidence.outputTokens();
        }
        int n = cases.size();
        System.out.printf("TOTAL recall=%.3f precision=%.3f accuracy=%.3f inputTokens=%d outputTokens=%d seconds=%d%n",
                recall / n, precision / n, accuracy / n, input, output, (System.nanoTime() - start) / 1_000_000_000);
    }
}
