package vn.xnk.platform.documentcheck;

import java.nio.charset.StandardCharsets;
import java.util.Optional;

/** Nội dung gửi cho model: tệp gốc (PDF, ảnh) hoặc văn bản đã đổi từ XLSX. */
sealed interface DocumentContent {

    /** @param mediaType application/pdf, image/png hoặc image/jpeg */
    record Binary(String mediaType, byte[] bytes) implements DocumentContent {

        boolean isImage() {
            return mediaType.startsWith("image/");
        }
    }

    record Text(String text) implements DocumentContent {
    }

    /** Nhận loại tệp theo nội dung, không tin tên hay content-type. Rỗng khi không hỗ trợ hoặc không đọc được. */
    static Optional<DocumentContent> of(byte[] bytes) {
        if (startsWith(bytes, "%PDF-".getBytes(StandardCharsets.US_ASCII))) {
            return Optional.of(new Binary("application/pdf", bytes));
        }
        if (startsWith(bytes, new byte[] {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'})) {
            return Optional.of(new Binary("image/png", bytes));
        }
        if (startsWith(bytes, new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF})) {
            return Optional.of(new Binary("image/jpeg", bytes));
        }
        if (startsWith(bytes, new byte[] {'P', 'K', 3, 4})) {
            return XlsxText.read(bytes).map(Text::new);
        }
        return Optional.empty();
    }

    private static boolean startsWith(byte[] bytes, byte[] prefix) {
        return bytes.length >= prefix.length
                && java.util.Arrays.equals(bytes, 0, prefix.length, prefix, 0, prefix.length);
    }
}
