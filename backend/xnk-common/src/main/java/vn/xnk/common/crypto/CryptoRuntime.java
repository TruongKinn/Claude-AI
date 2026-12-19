package vn.xnk.common.crypto;

/**
 * Điểm truy cập {@link FieldCipher} cho JPA converter. Hibernate tạo converter bằng reflection nên không tiêm được
 * bean; {@code CryptoConfig} cài đặt cipher khi context khởi động.
 */
public final class CryptoRuntime {

    private static volatile FieldCipher cipher;

    private CryptoRuntime() {
    }

    static void install(FieldCipher installed) {
        cipher = installed;
    }

    public static FieldCipher cipher() {
        FieldCipher current = cipher;
        if (current == null) {
            throw new IllegalStateException("Mã hóa dữ liệu chưa được khởi tạo (CryptoConfig chưa chạy)");
        }
        return current;
    }
}
