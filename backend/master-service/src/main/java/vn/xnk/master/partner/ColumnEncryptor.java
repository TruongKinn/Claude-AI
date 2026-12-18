package vn.xnk.master.partner;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;
import vn.xnk.master.config.MasterProperties;

/**
 * Mã hóa mức cột cho {@code partner.tax_no_enc} và {@code partner.bank_account_enc} (AES-256-GCM, FR-032).
 * Khóa lấy từ biến môi trường {@code PARTNER_ENCRYPTION_KEY} (base64, 32 byte). Mỗi giá trị có IV ngẫu nhiên;
 * kết quả là base64 của {@code iv || ciphertext || tag}.
 */
@Component
public class ColumnEncryptor {

    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private final SecretKey key;
    private final SecureRandom random = new SecureRandom();

    public ColumnEncryptor(MasterProperties properties) {
        byte[] raw = Base64.getDecoder().decode(properties.partnerEncryptionKey());
        if (raw.length != 32) {
            throw new IllegalStateException("PARTNER_ENCRYPTION_KEY phải là 32 byte (AES-256) mã hóa base64");
        }
        this.key = new SecretKeySpec(raw, "AES");
    }

    public String encrypt(String plain) {
        if (plain == null) {
            return null;
        }
        try {
            byte[] iv = new byte[IV_BYTES];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] ciphertext = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(iv.length + ciphertext.length)
                    .put(iv).put(ciphertext).array());
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Không mã hóa được cột đối tác", ex);
        }
    }

    public String decrypt(String encoded) {
        if (encoded == null) {
            return null;
        }
        try {
            ByteBuffer buf = ByteBuffer.wrap(Base64.getDecoder().decode(encoded));
            byte[] iv = new byte[IV_BYTES];
            buf.get(iv);
            byte[] ciphertext = new byte[buf.remaining()];
            buf.get(ciphertext);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException ex) {
            throw new IllegalStateException("Không giải mã được cột đối tác", ex);
        }
    }

    /** Che giá trị cho người không có partner:manage: giữ 4 số cuối, ví dụ {@code ****1234}. */
    public static String mask(String plain) {
        if (plain == null) {
            return null;
        }
        if (plain.length() <= 4) {
            return "****";
        }
        return "****" + plain.substring(plain.length() - 4);
    }
}
