package vn.xnk.common.audit;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** Che dữ liệu nhạy cảm trong nhật ký kiểm toán và log (FR-032): chỉ giữ 4 ký tự cuối. */
public final class SensitiveDataMasker {

    private static final Set<String> SENSITIVE_KEYS = Set.of(
            "taxNo", "taxNoEnc", "bankAccount", "bankAccountEnc", "password", "token", "accessToken", "secret");

    private SensitiveDataMasker() {
    }

    public static boolean isSensitive(String key) {
        return key != null && SENSITIVE_KEYS.contains(key);
    }

    public static String mask(String value) {
        if (value == null) {
            return null;
        }
        if (value.length() <= 4) {
            return "****";
        }
        return "****" + value.substring(value.length() - 4);
    }

    /** Che các khóa nhạy cảm, kể cả trong đối tượng lồng nhau. Không thay đổi bản gốc. */
    public static Map<String, Object> maskFields(Map<String, Object> source) {
        if (source == null) {
            return null;
        }
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : source.entrySet()) {
            Object v = e.getValue();
            if (isSensitive(e.getKey()) && v != null) {
                out.put(e.getKey(), mask(String.valueOf(v)));
            } else if (v instanceof Map<?, ?> nested) {
                @SuppressWarnings("unchecked")
                Map<String, Object> casted = (Map<String, Object>) nested;
                out.put(e.getKey(), maskFields(casted));
            } else {
                out.put(e.getKey(), v);
            }
        }
        return out;
    }
}
