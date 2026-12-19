package vn.xnk.common.crypto;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cấu hình mã hóa dữ liệu. {@code kek} (base64, 32 byte) là khóa bọc (KEK) từ biến môi trường XNK_CRYPTO_KEK: nếu có,
 * khóa dữ liệu trong bảng crypto_key được bọc bằng KEK trước khi ghi xuống DB. Nếu thiếu, khóa được lưu dạng thô và
 * hệ thống ghi cảnh báo khi khởi động.
 *
 * <p>{@code adminPath}: gốc của API quản trị mã hóa, mỗi service đặt theo gateway của mình.
 */
@ConfigurationProperties("xnk.crypto")
public record CryptoProperties(String kek, String adminPath) {

    public CryptoProperties {
        if (adminPath == null || adminPath.isBlank()) {
            adminPath = "/api/v1/admin/crypto";
        }
        if (kek == null) {
            kek = "";
        }
    }
}
