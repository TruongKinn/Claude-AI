package vn.xnk.common.crypto;

import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * AES-256-GCM thô: kết quả là {@code iv(12 byte) || ciphertext || tag(16 byte)}. Mỗi lần mã hóa một IV ngẫu nhiên.
 * Lớp nội bộ; phần định dạng chuỗi lưu trong DB nằm ở {@link FieldCipher}.
 */
final class AesGcm {

    static final int IV_BYTES = 12;
    static final int TAG_BYTES = 16;
    private static final int TAG_BITS = TAG_BYTES * 8;
    private static final SecureRandom RANDOM = new SecureRandom();

    private AesGcm() {
    }

    static byte[] seal(SecretKey key, byte[] plain) {
        byte[] iv = new byte[IV_BYTES];
        RANDOM.nextBytes(iv);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] ciphertext = cipher.doFinal(plain);
            return ByteBuffer.allocate(iv.length + ciphertext.length).put(iv).put(ciphertext).array();
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Không mã hóa được dữ liệu", ex);
        }
    }

    static byte[] open(SecretKey key, byte[] sealed) {
        if (sealed.length < IV_BYTES + TAG_BYTES) {
            throw new IllegalStateException("Dữ liệu mã hóa quá ngắn, không đúng định dạng");
        }
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, sealed, 0, IV_BYTES));
            return cipher.doFinal(sealed, IV_BYTES, sealed.length - IV_BYTES);
        } catch (GeneralSecurityException ex) {
            // Sai khóa hoặc dữ liệu bị sửa: GCM xác thực thất bại. Không lộ nội dung.
            throw new IllegalStateException("Không giải mã được dữ liệu: sai khóa hoặc dữ liệu bị thay đổi", ex);
        }
    }
}
