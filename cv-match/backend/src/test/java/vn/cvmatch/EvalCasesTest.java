package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class EvalCasesTest {
    @Test void has20WellFormedCases() {
        var cases = EvalCase.loadAll();
        assertThat(cases).hasSize(20).allSatisfy(c -> {
            assertThat(c.cv()).isNotBlank();
            assertThat(c.jd()).isNotBlank();
            assertThat(c.expected()).isNotEmpty().allSatisfy(
                    e -> assertThat(QuoteVerifier.normalize(c.jd())).contains(QuoteVerifier.normalize(e.skill())));
        });
    }
}
