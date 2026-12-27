package vn.xnk.platform.documentcheck;

import java.math.BigDecimal;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Đọc số in trên chứng từ theo cả kiểu {@code 1,234.50} và {@code 1.234,50}. Trả mọi cách đọc hợp lệ:
 * <ul>
 *   <li>rỗng: không phải số, hoặc nhóm hàng nghìn sai chỗ;</li>
 *   <li>một phần tử: chắc chắn;</li>
 *   <li>hai phần tử: mơ hồ, ví dụ {@code 1,234} là 1234 hoặc 1.234. Người gọi quyết định bằng giá trị mong đợi.</li>
 * </ul>
 */
final class NumberReader {

    private static final int MAX_CHARS = 40;

    /** Số có thể đi kèm ký hiệu tiền hoặc đơn vị ở trước hoặc sau: "USD 1,234.50", "100 PCS". */
    private static final Pattern NUMBER = Pattern.compile(
            "(?:[\\p{L}\\p{Sc}]{1,10}\\.?\\s*)?([+-]?)\\s*(\\d(?:[\\d.,'’ ]*\\d)?)\\s*(?:[\\p{L}\\p{Sc}]{1,10}\\.?)?");
    private static final Pattern SPACED = Pattern.compile("(\\d{1,3}(?:[ '’]\\d{3})+)(?:[.,](\\d+))?");

    private NumberReader() {
    }

    static List<BigDecimal> read(String raw) {
        if (raw == null || raw.length() > MAX_CHARS) {
            return List.of();
        }
        // Mọi loại khoảng trắng (kể cả không ngắt dòng) về một dấu cách thường.
        String text = raw.replaceAll("[\\s\\u00A0\\u2007\\u2009\\u202F]+", " ").trim();
        Matcher m = NUMBER.matcher(text);
        if (!m.matches()) {
            return List.of();
        }
        boolean negative = "-".equals(m.group(1));
        return readings(m.group(2)).stream().map(BigDecimal::new).map(v -> negative ? v.negate() : v).toList();
    }

    private static List<String> readings(String body) {
        if (body.matches(".*[ '’].*")) {
            Matcher m = SPACED.matcher(body);
            if (!m.matches()) {
                return List.of();
            }
            String whole = m.group(1).replaceAll("[ '’]", "");
            return List.of(m.group(2) == null ? whole : whole + "." + m.group(2));
        }
        int lastDot = body.lastIndexOf('.');
        int lastComma = body.lastIndexOf(',');
        if (lastDot < 0 && lastComma < 0) {
            return List.of(body);
        }
        if (lastDot >= 0 && lastComma >= 0) {
            // Có cả hai dấu: dấu đứng sau cùng là dấu thập phân và chỉ được xuất hiện một lần.
            char decimal = lastDot > lastComma ? '.' : ',';
            char group = decimal == '.' ? ',' : '.';
            int at = body.lastIndexOf(decimal);
            String whole = body.substring(0, at);
            if (body.indexOf(decimal) != at || !isGrouped(whole, group)) {
                return List.of();
            }
            return List.of(strip(whole, group) + "." + body.substring(at + 1));
        }
        char separator = lastDot >= 0 ? '.' : ',';
        int at = body.indexOf(separator);
        if (at != body.lastIndexOf(separator)) {
            // Lặp lại nhiều lần thì chỉ có thể là dấu hàng nghìn.
            return isGrouped(body, separator) ? List.of(strip(body, separator)) : List.of();
        }
        String whole = body.substring(0, at);
        String fraction = body.substring(at + 1);
        String asDecimal = whole + "." + fraction;
        if (fraction.length() == 3 && whole.matches("[1-9]\\d{0,2}")) {
            return List.of(asDecimal, whole + fraction);
        }
        return List.of(asDecimal);
    }

    private static boolean isGrouped(String whole, char group) {
        return whole.matches("\\d{1,3}(?:" + Pattern.quote(String.valueOf(group)) + "\\d{3})+");
    }

    private static String strip(String text, char group) {
        return text.replace(String.valueOf(group), "");
    }
}
