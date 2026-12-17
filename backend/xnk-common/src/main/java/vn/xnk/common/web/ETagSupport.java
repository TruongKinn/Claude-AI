package vn.xnk.common.web;

/** Khóa lạc quan qua ETag và If-Match (api-conventions mục 6). */
public final class ETagSupport {

    private ETagSupport() {
    }

    public static String etag(long version) {
        return "\"" + version + "\"";
    }

    /** Đọc phiên bản từ If-Match; thiếu header thì ném 428. */
    public static long requireVersion(String ifMatch) {
        if (ifMatch == null || ifMatch.isBlank()) {
            throw new ApiException(ErrorCode.PRECONDITION_REQUIRED, "Thiếu header If-Match");
        }
        return parse(ifMatch);
    }

    /** Sai phiên bản thì ném 409 VERSION_CONFLICT. */
    public static void checkMatch(String ifMatch, long currentVersion) {
        if (requireVersion(ifMatch) != currentVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
    }

    private static long parse(String ifMatch) {
        String value = ifMatch.trim();
        if (value.startsWith("W/")) {
            value = value.substring(2);
        }
        value = value.replace("\"", "");
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "If-Match không hợp lệ");
        }
    }
}
