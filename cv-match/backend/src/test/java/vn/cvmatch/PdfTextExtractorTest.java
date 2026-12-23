package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class PdfTextExtractorTest {
    private final PdfTextExtractor extractor = new PdfTextExtractor();

    private void assertCode(byte[] input, int status, String code) {
        assertThatThrownBy(() -> extractor.extract(input))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.status()).isEqualTo(status);
                    assertThat(e.code()).isEqualTo(code);
                });
    }

    @Test void extractsText() { assertThat(extractor.extract(Pdfs.with("Java Spring Boot"))).contains("Java Spring Boot"); }
    @Test void rejectsNonPdf() { assertCode("hello".getBytes(), 400, "INVALID_FILE"); }
    @Test void rejectsOver5Mb() { assertCode(new byte[5 * 1024 * 1024 + 1], 413, "FILE_TOO_LARGE"); }
    @Test void rejectsBrokenPdf() { assertCode("%PDF-1.7 rac".getBytes(), 400, "INVALID_FILE"); }
    @Test void rejectsPasswordPdf() { assertCode(Pdfs.passwordProtected(), 400, "INVALID_FILE"); }
    @Test void rejectsScannedPdf() { assertCode(Pdfs.blankPage(), 422, "NO_TEXT"); }
}
