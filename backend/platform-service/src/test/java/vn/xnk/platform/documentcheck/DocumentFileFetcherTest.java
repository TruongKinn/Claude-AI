package vn.xnk.platform.documentcheck;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

@ExtendWith(OutputCaptureExtension.class)
class DocumentFileFetcherTest {

    private final FakeHttp http = new FakeHttp();
    private final DocumentFileFetcher fetcher = new DocumentFileFetcher();

    @AfterEach
    void stop() {
        http.close();
    }

    @Test
    void tảiĐúngNộiDung() {
        http.reply("/tep", 200, new byte[] {1, 2, 3});
        assertThat(fetcher.fetch(http.url() + "/tep?X-Sig=bimat")).containsExactly(1, 2, 3);
    }

    @Test
    void khôngTheoChuyểnHướng() {
        http.redirect("/tep", http.url() + "/noi-bo");
        http.reply("/noi-bo", 200, "x");
        assertFails(http.url() + "/tep", ErrorCode.DEPENDENCY_UNAVAILABLE);
        assertThat(http.requests("/noi-bo")).isEmpty();
    }

    @Test
    void quá20MbLà422() {
        http.reply("/tep", 200, new byte[DocumentFileFetcher.MAX_BYTES + 1]);
        assertFails(http.url() + "/tep", ErrorCode.VALIDATION_ERROR);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "file:///etc/hosts", "không phải url?X-Sig=bimat", "ftp://127.0.0.1/a?X-Sig=bimat",
            "http://127.0.0.1:1/tep?X-Sig=bimat"})
    void urlHỏngLà503VàKhôngLộChữKý(String url, CapturedOutput output) {
        assertFails(url, ErrorCode.DEPENDENCY_UNAVAILABLE);
        assertThat(output.getAll()).doesNotContain("bimat");
    }

    private void assertFails(String url, ErrorCode code) {
        assertThatThrownBy(() -> fetcher.fetch(url)).isInstanceOfSatisfying(ApiException.class, ex -> {
            assertThat(ex.getCode()).isEqualTo(code);
            assertThat(ex.getMessage()).doesNotContain("bimat");
        });
    }
}
