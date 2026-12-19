package vn.xnk.platform.apigateway;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;
import vn.xnk.common.crypto.FieldCipher;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Khóa của API common: khóa truy cập và khóa mã hóa phản hồi. Cả hai được lưu dạng mã hóa bằng khóa dữ liệu của
 * platform để quản trị xem lại được; chỉ mã băm SHA-256 của khóa truy cập được dùng để xác thực.
 *
 * <p>Phản hồi mã hóa: AES-256-GCM, IV 12 byte ngẫu nhiên, định dạng {@code base64(iv || ciphertext || tag)}, khóa là
 * 32 byte (base64) của client được chọn.
 */
@Component
public class ApiSecrets {

    private static final SecureRandom RANDOM = new SecureRandom();
    private final FieldCipher cipher;

    public ApiSecrets(FieldCipher cipher) {
        this.cipher = cipher;
    }

    /** Mã hóa để lưu DB. */
    public String seal(String plain) {
        return cipher.encryptText(plain);
    }

    /** Giải mã giá trị đã lưu; null nếu chưa có. */
    public String reveal(String stored) {
        return stored == null ? null : cipher.decryptText(stored);
    }

    /** Khóa mã hóa mới: 32 byte ngẫu nhiên, base64 chuẩn. */
    public static String newEncryptionKey() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }

    /** Mã hóa nội dung phản hồi bằng khóa base64 (32 byte). */
    public static String encryptPayload(String keyBase64, byte[] plain) {
        try {
            byte[] key = Base64.getDecoder().decode(keyBase64);
            byte[] iv = new byte[12];
            RANDOM.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
            byte[] ct = c.doFinal(plain);
            byte[] out = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, out, 0, iv.length);
            System.arraycopy(ct, 0, out, iv.length, ct.length);
            return Base64.getEncoder().encodeToString(out);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Không mã hóa được phản hồi");
        }
    }

    /** Dùng trong test: giải mã nội dung đã mã hóa bằng {@link #encryptPayload}. */
    static String decryptPayload(String keyBase64, String payload) throws GeneralSecurityException {
        byte[] sealed = Base64.getDecoder().decode(payload);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(Base64.getDecoder().decode(keyBase64), "AES"),
                new GCMParameterSpec(128, sealed, 0, 12));
        return new String(c.doFinal(sealed, 12, sealed.length - 12), StandardCharsets.UTF_8);
    }
}
