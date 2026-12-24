package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;
import static vn.cvmatch.QuoteVerifier.contains;

import java.text.Normalizer;
import org.junit.jupiter.api.Test;

class QuoteVerifierTest {
    @Test void ignoresCaseAndLineBreaks() { assertThat(contains("Kinh nghiệm\n  Spring \u00A0 Boot", "spring boot")).isTrue(); }
    @Test void matchesDecomposedVietnamese() {
        assertThat(contains(Normalizer.normalize("Phát triển hệ thống", Normalizer.Form.NFD), "phát triển")).isTrue();
    }
    @Test void doesNotMatchInsideAWord() { assertThat(contains("Thành thạo JavaScript", "Java")).isFalse(); }
    @Test void findsLaterStandaloneMatch() { assertThat(contains("JavaScript và Java", "Java")).isTrue(); }
    @Test void matchesSymbols() { assertThat(contains("Dùng C++ và .NET", "C++")).isTrue(); }
    @Test void rejectsBlankAndNull() {
        assertThat(contains("abc", "  ")).isFalse();
        assertThat(contains("abc", null)).isFalse();
    }
}
