package vn.xnk.platform.documentcheck;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.platform.documentcheck.CheckTypes.ExtractedLine;
import vn.xnk.platform.documentcheck.CheckTypes.Extraction;

/**
 * Kiểm tra chặt JSON do model trả về: đúng khóa, đúng kiểu, có giới hạn độ dài và số dòng. Sai bất kỳ điều gì thì trả
 * rỗng và cả kết quả bị bỏ, không cố dùng phần còn lại.
 */
final class ExtractionParser {

    static final int MAX_LINES = 200;
    private static final int MAX_JSON_CHARS = 200_000;
    private static final int MAX_DESCRIPTION = 500;
    private static final int MAX_CODE = 100;
    private static final int MAX_NUMBER = 40;
    private static final int MAX_CURRENCY = 10;
    private static final Set<String> ROOT_KEYS = Set.of("number", "currency", "total", "lines");
    private static final Set<String> LINE_KEYS = Set.of("description", "sku", "quantity", "unitPrice", "lineTotal");

    /** Dữ liệu không đúng khuôn; chỉ dùng trong lớp này. */
    private static final class Rejected extends RuntimeException {

        Rejected() {
            super(null, null, false, false);
        }
    }

    private ExtractionParser() {
    }

    static Optional<Extraction> parse(ObjectMapper mapper, String json) {
        if (json == null || json.isBlank() || json.length() > MAX_JSON_CHARS) {
            return Optional.empty();
        }
        try {
            JsonNode root = mapper.readTree(json);
            requireKeys(root, ROOT_KEYS);
            JsonNode lines = root.get("lines");
            if (lines == null || !lines.isArray() || lines.size() > MAX_LINES) {
                return Optional.empty();
            }
            List<ExtractedLine> out = new ArrayList<>();
            for (JsonNode line : lines) {
                requireKeys(line, LINE_KEYS);
                out.add(new ExtractedLine(text(line, "description", MAX_DESCRIPTION), text(line, "sku", MAX_CODE),
                        text(line, "quantity", MAX_NUMBER), text(line, "unitPrice", MAX_NUMBER),
                        text(line, "lineTotal", MAX_NUMBER)));
            }
            return Optional.of(new Extraction(text(root, "number", MAX_CODE), text(root, "currency", MAX_CURRENCY),
                    text(root, "total", MAX_NUMBER), List.copyOf(out)));
        } catch (JacksonException | Rejected ex) {
            return Optional.empty();
        }
    }

    private static void requireKeys(JsonNode node, Set<String> allowed) {
        if (node == null || !node.isObject() || !allowed.containsAll(node.propertyNames())) {
            throw new Rejected();
        }
    }

    /** Chuỗi hoặc null; ký tự điều khiển thành dấu cách, rỗng thành null. Số hay kiểu khác bị từ chối. */
    private static String text(JsonNode node, String field, int max) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            return null;
        }
        if (!value.isString() || value.asString().length() > max) {
            throw new Rejected();
        }
        String text = value.asString().replaceAll("\\p{Cntrl}", " ").trim();
        return text.isEmpty() ? null : text;
    }
}
