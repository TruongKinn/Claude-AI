package vn.xnk.common.crypto;

import javax.crypto.SecretKey;

/** Nguồn khóa mã hóa theo phiên bản. {@link CryptoKeyStore} là bản cài đặt dựa trên bảng crypto_key. */
public interface KeySource {

    /** Phiên bản đang dùng để mã hóa dữ liệu mới. */
    int activeVersion();

    /** Khóa của một phiên bản (kể cả khóa đã xoay vòng, để giải mã dữ liệu cũ). */
    SecretKey key(int version);
}
