package vn.xnk.common.crypto;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

/**
 * Mã hóa mức cột cho dữ liệu liên quan tới tiền (AES-256-GCM).
 *
 * <p>Định dạng lưu trong DB: {@code enc:v1:<phiên bản khóa>:<base64(iv || ciphertext || tag)>}. Phiên bản khóa nằm
 * trong chuỗi nên dữ liệu cũ vẫn giải mã được sau khi xoay khóa; việc xoay khóa chỉ đổi khóa dùng để mã hóa mới.
 *
 * <p>Giá trị không có tiền tố {@link #PREFIX} được coi là bản rõ cũ (dữ liệu trước khi bật mã hóa) và được đọc
 * nguyên trạng. Bước backfill sẽ mã hóa lại các giá trị này.
 */
public class FieldCipher {

    public static final String PREFIX = "enc:v1:";

    private final KeySource keys;

    public FieldCipher(KeySource keys) {
        this.keys = keys;
    }

    /** Làm tròn HALF_UP về đúng số lẻ của cột (như numeric(19,4) của PostgreSQL) rồi mã hóa. */
    public String encryptDecimal(BigDecimal value, int scale) {
        if (value == null) {
            return null;
        }
        return encryptText(value.setScale(scale, RoundingMode.HALF_UP).toPlainString());
    }

    public BigDecimal decryptDecimal(String stored) {
        if (stored == null) {
            return null;
        }
        String plain = isEncrypted(stored) ? decryptText(stored) : stored;
        return new BigDecimal(plain.trim());
    }

    public String encryptText(String plain) {
        if (plain == null) {
            return null;
        }
        int version = keys.activeVersion();
        byte[] sealed = AesGcm.seal(keys.key(version), plain.getBytes(StandardCharsets.UTF_8));
        return PREFIX + version + ":" + Base64.getEncoder().encodeToString(sealed);
    }

    public String decryptText(String stored) {
        if (stored == null) {
            return null;
        }
        if (!isEncrypted(stored)) {
            throw new IllegalArgumentException("Không phải dữ liệu đã mã hóa");
        }
        String rest = stored.substring(PREFIX.length());
        int sep = rest.indexOf(':');
        if (sep <= 0) {
            throw new IllegalStateException("Định dạng dữ liệu mã hóa không hợp lệ");
        }
        int version;
        try {
            version = Integer.parseInt(rest.substring(0, sep));
        } catch (NumberFormatException ex) {
            throw new IllegalStateException("Định dạng dữ liệu mã hóa không hợp lệ", ex);
        }
        byte[] sealed = Base64.getDecoder().decode(rest.substring(sep + 1));
        return new String(AesGcm.open(keys.key(version), sealed), StandardCharsets.UTF_8);
    }

    public static boolean isEncrypted(String stored) {
        return stored != null && stored.startsWith(PREFIX);
    }

    /** Phiên bản khóa của một giá trị đã mã hóa; -1 nếu là bản rõ. */
    public static int keyVersionOf(String stored) {
        if (!isEncrypted(stored)) {
            return -1;
        }
        String rest = stored.substring(PREFIX.length());
        int sep = rest.indexOf(':');
        return sep <= 0 ? -1 : Integer.parseInt(rest.substring(0, sep));
    }
}
