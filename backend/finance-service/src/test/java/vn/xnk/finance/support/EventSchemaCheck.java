package vn.xnk.finance.support;

import java.io.InputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Kiểm một sự kiện với JSON Schema của nó trong xnk-common ({@code /events/<type>.v1.json}). Chỉ hỗ trợ đúng các từ khóa mà
 * schema sự kiện dùng và ném lỗi khi gặp từ khóa lạ, nên không bỏ sót ràng buộc; nhờ vậy finance không cần thêm thư viện.
 */
public final class EventSchemaCheck {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Set<String> IGNORED = Set.of("$schema", "$id", "title", "description");

    private EventSchemaCheck() {
    }

    public static List<String> violations(String eventType, String event) {
        try (InputStream in = EventSchemaCheck.class.getResourceAsStream("/events/" + eventType + ".v1.json")) {
            List<String> errors = new ArrayList<>();
            check(JSON.readTree(in), JSON.readTree(event), "$", errors);
            return errors;
        } catch (java.io.IOException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static void check(JsonNode schema, JsonNode value, String path, List<String> errors) {
        for (Map.Entry<String, JsonNode> rule : schema.properties()) {
            JsonNode arg = rule.getValue();
            boolean ok = switch (rule.getKey()) {
                case "type" -> arg.isArray() ? arg.valueStream().anyMatch(t -> isType(t.asString(), value))
                        : isType(arg.asString(), value);
                case "const" -> arg.equals(value);
                case "enum" -> arg.valueStream().anyMatch(value::equals);
                case "pattern" -> !value.isString() || value.asString().matches(arg.asString());
                case "format" -> !value.isString() || hasFormat(arg.asString(), value.asString());
                case "required" -> !value.isObject() || arg.valueStream().allMatch(f -> value.has(f.asString()));
                case "anyOf" -> arg.valueStream().anyMatch(s -> isValid(s, value));
                case "not" -> !isValid(arg, value);
                case "properties" -> {
                    arg.properties().forEach(p -> {
                        if (value.has(p.getKey())) {
                            check(p.getValue(), value.get(p.getKey()), path + "." + p.getKey(), errors);
                        }
                    });
                    yield true;
                }
                default -> {
                    if (!IGNORED.contains(rule.getKey())) {
                        throw new IllegalStateException("Chưa hỗ trợ từ khóa schema " + rule.getKey());
                    }
                    yield true;
                }
            };
            if (!ok) {
                errors.add(path + ": sai " + rule.getKey() + " " + arg + ", nhận " + value);
            }
        }
    }

    private static boolean isValid(JsonNode schema, JsonNode value) {
        List<String> errors = new ArrayList<>();
        check(schema, value, "$", errors);
        return errors.isEmpty();
    }

    private static boolean isType(String type, JsonNode value) {
        return switch (type) {
            case "object" -> value.isObject();
            case "array" -> value.isArray();
            case "string" -> value.isString();
            case "integer" -> value.isIntegralNumber();
            case "boolean" -> value.isBoolean();
            case "null" -> value.isNull();
            default -> throw new IllegalStateException("Chưa hỗ trợ kiểu " + type);
        };
    }

    private static boolean hasFormat(String format, String value) {
        try {
            switch (format) {
                case "uuid" -> UUID.fromString(value);
                case "date" -> LocalDate.parse(value);
                case "date-time" -> Instant.parse(value);
                default -> throw new IllegalStateException("Chưa hỗ trợ định dạng " + format);
            }
            return true;
        } catch (IllegalArgumentException | java.time.DateTimeException ex) {
            return false;
        }
    }
}
