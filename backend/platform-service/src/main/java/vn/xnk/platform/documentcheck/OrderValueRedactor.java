package vn.xnk.platform.documentcheck;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import vn.xnk.platform.documentcheck.CheckTypes.Code;
import vn.xnk.platform.documentcheck.CheckTypes.ExtractedLine;
import vn.xnk.platform.documentcheck.CheckTypes.Finding;
import vn.xnk.platform.documentcheck.DocumentCheckStore.View;

/**
 * Che giá trị lấy từ đơn hàng với người xem không có {@code order:read}: bỏ {@code expected}, và bỏ mã hàng của đơn
 * khỏi {@code field} và {@code message} nếu mã đó không in trên chính chứng từ. Kết quả, mã phát hiện và giá trị trích
 * từ chứng từ giữ nguyên. Chỉ áp khi trả ra API; bản lưu vẫn đầy đủ.
 */
final class OrderValueRedactor {

    private static final Pattern GROUP_FIELD = Pattern.compile("lines\\[(.*)]\\.(\\w+)", Pattern.DOTALL);

    private OrderValueRedactor() {
    }

    static View redact(View view) {
        Set<String> printed = view.lines().stream().map(ExtractedLine::sku).filter(sku -> sku != null)
                .map(OrderValueRedactor::key).collect(Collectors.toSet());
        List<Finding> findings = view.findings().stream().map(f -> redact(f, printed)).toList();
        return new View(view.id(), view.documentId(), view.documentVersion(), view.orderId(), view.result(),
                view.provider(), view.model(), view.extractedNumber(), view.extractedCurrency(),
                view.extractedTotal(), view.lines(), findings, view.createdBy(), view.createdAt());
    }

    private static Finding redact(Finding f, Set<String> printed) {
        String field = f.field();
        String message = f.message();
        Matcher group = GROUP_FIELD.matcher(field);
        if (f.code() == Code.LINE_MISSING) {
            field = "lines";
            message = "Chứng từ thiếu một sản phẩm của đơn";
        } else if (group.matches() && !printed.contains(key(group.group(1)))) {
            field = "lines." + group.group(2);
            message = generic(f.code());
        }
        return new Finding(f.severity(), f.code(), field, null, f.actual(), message);
    }

    private static String generic(Code code) {
        return switch (code) {
            case QUANTITY -> "Số lượng của một sản phẩm khác với đơn";
            case UNIT_PRICE -> "Đơn giá của một sản phẩm khác với đơn";
            case LINE_TOTAL -> "Thành tiền của một sản phẩm khác với đơn";
            case CROSS_DOCUMENT_QUANTITY -> "Số lượng của một sản phẩm khác với chứng từ còn lại của đơn";
            default -> "Không đọc chắc chắn được một giá trị trên chứng từ";
        };
    }

    private static String key(String sku) {
        return sku.trim().toUpperCase(Locale.ROOT);
    }
}
