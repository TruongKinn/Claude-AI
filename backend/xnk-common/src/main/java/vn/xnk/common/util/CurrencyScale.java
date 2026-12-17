package vn.xnk.common.util;

import java.util.Map;

/** Số chữ số thập phân theo đồng tiền (bảng currency, data-model.md; R12). */
public final class CurrencyScale {

    private static final Map<String, Integer> SCALES = Map.of(
            "VND", 0,
            "JPY", 0,
            "KRW", 0,
            "USD", 2,
            "EUR", 2,
            "GBP", 2,
            "CNY", 2,
            "SGD", 2,
            "THB", 2);

    private CurrencyScale() {
    }

    /** Trả số chữ số thập phân; đồng tiền không được hỗ trợ thì ném IllegalArgumentException. */
    public static int scaleOf(String currency) {
        Integer scale = currency == null ? null : SCALES.get(currency);
        if (scale == null) {
            throw new IllegalArgumentException("Đồng tiền không hỗ trợ: " + currency);
        }
        return scale;
    }

    public static boolean isSupported(String currency) {
        return currency != null && SCALES.containsKey(currency);
    }
}
