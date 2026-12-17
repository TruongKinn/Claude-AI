package vn.xnk.common.audit;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;

class SensitiveDataMaskerTest {

    @Test
    void keepsOnlyLastFourCharacters() {
        assertThat(SensitiveDataMasker.mask("0123456789")).isEqualTo("****6789");
        assertThat(SensitiveDataMasker.mask("1234")).isEqualTo("****");
    }

    @Test
    void masksSensitiveKeysIncludingNestedObjects() {
        Map<String, Object> before = Map.of(
                "name", "Công ty A",
                "taxNo", "0101234567",
                "bank", Map.of("bankAccount", "123456789012"));

        Map<String, Object> masked = SensitiveDataMasker.maskFields(before);

        assertThat(masked.get("name")).isEqualTo("Công ty A");
        assertThat(masked.get("taxNo")).isEqualTo("****4567");
        assertThat(((Map<?, ?>) masked.get("bank")).get("bankAccount")).isEqualTo("****9012");
        // Bản gốc không bị thay đổi.
        assertThat(before.get("taxNo")).isEqualTo("0101234567");
    }
}
