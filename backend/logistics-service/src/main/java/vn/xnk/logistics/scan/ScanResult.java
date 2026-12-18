package vn.xnk.logistics.scan;

/**
 * Kết quả quét của clamd.
 *
 * @param infected  {@code true} nếu clamd báo FOUND
 * @param signature tên chữ ký mã độc khi nhiễm, rỗng khi sạch
 */
public record ScanResult(boolean infected, String signature) {

    public static ScanResult clean() {
        return new ScanResult(false, "");
    }
}
