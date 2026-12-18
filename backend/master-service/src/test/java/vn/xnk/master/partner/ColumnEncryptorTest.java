package vn.xnk.master.partner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Base64;
import org.junit.jupiter.api.Test;
import vn.xnk.master.config.MasterProperties;

class ColumnEncryptorTest {

    private static final String KEY = Base64.getEncoder().encodeToString(new byte[32]);

    @Test
    void roundTripsPlaintextAndUsesRandomIv() {
        ColumnEncryptor encryptor = new ColumnEncryptor(properties(KEY));

        String first = encryptor.encrypt("0312345678");
        String second = encryptor.encrypt("0312345678");

        assertThat(first).isNotEqualTo("0312345678");
        assertThat(first).isNotEqualTo(second);
        assertThat(encryptor.decrypt(first)).isEqualTo("0312345678");
    }

    @Test
    void masksAllButLastFourDigits() {
        assertThat(ColumnEncryptor.mask("0312345678")).isEqualTo("****5678");
    }

    @Test
    void rejectsKeyThatIsNot256Bits() {
        String shortKey = Base64.getEncoder().encodeToString(new byte[16]);

        assertThatThrownBy(() -> new ColumnEncryptor(properties(shortKey)))
                .isInstanceOf(IllegalStateException.class);
    }

    private static MasterProperties properties(String key) {
        return new MasterProperties(null, key, null);
    }
}
