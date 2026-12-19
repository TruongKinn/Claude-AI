package vn.xnk.common.crypto;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.Map;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;

class FieldCipherTest {

    private static KeySource keys(Map<Integer, SecretKey> material, int active) {
        return new KeySource() {
            @Override
            public int activeVersion() {
                return active;
            }

            @Override
            public SecretKey key(int version) {
                SecretKey key = material.get(version);
                if (key == null) {
                    throw new IllegalStateException("không có khóa " + version);
                }
                return key;
            }
        };
    }

    private static SecretKey newKey() {
        try {
            KeyGenerator generator = KeyGenerator.getInstance("AES");
            generator.init(256);
            return generator.generateKey();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    @Test
    void roundTripDecimalKeepsColumnScale() {
        FieldCipher cipher = new FieldCipher(keys(Map.of(1, newKey()), 1));

        String stored = cipher.encryptDecimal(new BigDecimal("1234.5"), 4);

        assertThat(stored).startsWith(FieldCipher.PREFIX + "1:");
        assertThat(cipher.decryptDecimal(stored)).isEqualByComparingTo("1234.5000");
        assertThat(cipher.decryptDecimal(stored).scale()).isEqualTo(4);
    }

    @Test
    void sameValueEncryptsDifferentlyEachTime() {
        FieldCipher cipher = new FieldCipher(keys(Map.of(1, newKey()), 1));

        assertThat(cipher.encryptDecimal(BigDecimal.TEN, 4)).isNotEqualTo(cipher.encryptDecimal(BigDecimal.TEN, 4));
    }

    @Test
    void roundsHalfUpToColumnScaleLikeNumericColumn() {
        FieldCipher cipher = new FieldCipher(keys(Map.of(1, newKey()), 1));

        assertThat(cipher.decryptDecimal(cipher.encryptDecimal(new BigDecimal("0.123456789"), 8)))
                .isEqualByComparingTo("0.12345679");
        assertThat(cipher.decryptDecimal(cipher.encryptDecimal(new BigDecimal("2.00005"), 4)))
                .isEqualByComparingTo("2.0001");
    }

    @Test
    void legacyPlaintextIsReadAsIs() {
        FieldCipher cipher = new FieldCipher(keys(Map.of(1, newKey()), 1));

        assertThat(cipher.decryptDecimal("1000.0000")).isEqualByComparingTo("1000");
        assertThat(FieldCipher.isEncrypted("1000.0000")).isFalse();
    }

    @Test
    void oldKeyVersionStillDecryptsAfterRotation() {
        SecretKey v1 = newKey();
        SecretKey v2 = newKey();
        String stored = new FieldCipher(keys(Map.of(1, v1), 1)).encryptDecimal(BigDecimal.ONE, 4);

        FieldCipher rotated = new FieldCipher(keys(Map.of(1, v1, 2, v2), 2));

        assertThat(rotated.decryptDecimal(stored)).isEqualByComparingTo("1");
        assertThat(FieldCipher.keyVersionOf(stored)).isEqualTo(1);
        assertThat(FieldCipher.keyVersionOf(rotated.encryptDecimal(BigDecimal.ONE, 4))).isEqualTo(2);
    }

    @Test
    void tamperedCiphertextIsRejected() {
        FieldCipher cipher = new FieldCipher(keys(Map.of(1, newKey()), 1));
        String stored = cipher.encryptDecimal(BigDecimal.TEN, 4);
        char last = stored.charAt(stored.length() - 1);
        String tampered = stored.substring(0, stored.length() - 1) + (last == 'A' ? 'B' : 'A');

        assertThatThrownBy(() -> cipher.decryptDecimal(tampered)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void wrongKeyIsRejected() {
        String stored = new FieldCipher(keys(Map.of(1, newKey()), 1)).encryptDecimal(BigDecimal.TEN, 4);
        FieldCipher other = new FieldCipher(keys(Map.of(1, newKey()), 1));

        assertThatThrownBy(() -> other.decryptDecimal(stored)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void nullStaysNull() {
        FieldCipher cipher = new FieldCipher(keys(Map.of(1, newKey()), 1));

        assertThat(cipher.encryptDecimal(null, 4)).isNull();
        assertThat(cipher.decryptDecimal(null)).isNull();
    }
}
