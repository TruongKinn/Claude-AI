package vn.xnk.common.web;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;

/** Mã hóa con trỏ phân trang (opaque, base64url) gồm giá trị sắp xếp và id (api-conventions mục 4). */
public final class CursorCodec {

    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODER = Base64.getUrlDecoder();

    private CursorCodec() {
    }

    public record Position(String sortValue, UUID id) {
    }

    public static String encode(String sortValue, UUID id) {
        String raw = sortValue + "|" + id;
        return ENCODER.encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    public static Position decode(String cursor) {
        try {
            String raw = new String(DECODER.decode(cursor), StandardCharsets.UTF_8);
            int sep = raw.lastIndexOf('|');
            if (sep < 0) {
                throw new IllegalArgumentException("thiếu dấu phân tách");
            }
            return new Position(raw.substring(0, sep), UUID.fromString(raw.substring(sep + 1)));
        } catch (IllegalArgumentException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Con trỏ phân trang không hợp lệ");
        }
    }
}
