package vn.xnk.platform.assistant.tools;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;
import vn.xnk.platform.assistant.AssistantTool;
import vn.xnk.platform.assistant.DownstreamClient;

/**
 * Cơ sở cho công cụ "GET + query": kiểm tra tham số theo khai báo rồi gọi service đích. Tham số lạ bị bỏ qua
 * (không chuyển tiếp); tham số sai ném {@link IllegalArgumentException} trước khi gọi mạng.
 */
abstract class ReadOnlyGetTool implements AssistantTool {

    static final int MAX_LIMIT = 20;
    private static final Pattern CURRENCY = Pattern.compile("[A-Z]{3}");

    enum Kind { TEXT, UUID, DATE, CURRENCY, ENUM }

    record Param(String name, String description, Kind kind, List<String> values, boolean required) {

        static Param of(String name, String description, Kind kind, boolean required) {
            return new Param(name, description, kind, List.of(), required);
        }

        static Param enumOf(String name, String description, List<String> values) {
            return new Param(name, description, Kind.ENUM, values, false);
        }
    }

    private final String name;
    private final String description;
    private final DownstreamClient client;
    private final String baseUrl;
    private final String path;
    private final List<Param> params;
    private final boolean paged;
    private final JsonNode schema;

    /**
     * @param path   đường dẫn; chứa {@code {id}} thì công cụ nhận tham số {@code id} (UUID) bắt buộc
     * @param paged  true thì luôn gửi {@code limit} (tối đa 20) và nhận tham số {@code limit}
     */
    ReadOnlyGetTool(String name, String description, DownstreamClient client, ObjectMapper mapper, String baseUrl,
            String path, List<Param> params, boolean paged) {
        this.name = name;
        this.description = description;
        this.client = client;
        this.baseUrl = baseUrl;
        this.path = path;
        this.params = params;
        this.paged = paged;
        this.schema = buildSchema(mapper);
    }

    private JsonNode buildSchema(ObjectMapper mapper) {
        ObjectNode root = mapper.createObjectNode();
        root.put("type", "object");
        ObjectNode props = root.putObject("properties");
        var required = root.putArray("required");
        if (path.contains("{id}")) {
            props.putObject("id").put("type", "string").put("format", "uuid").put("description", "Mã định danh (UUID)");
            required.add("id");
        }
        for (Param p : params) {
            ObjectNode node = props.putObject(p.name());
            node.put("type", "string").put("description", p.description());
            if (p.kind() == Kind.ENUM) {
                var values = node.putArray("enum");
                p.values().forEach(values::add);
            }
            if (p.required()) {
                required.add(p.name());
            }
        }
        if (paged) {
            props.putObject("limit").put("type", "integer").put("minimum", 1).put("maximum", MAX_LIMIT)
                    .put("description", "Số bản ghi tối đa (mặc định và tối đa 20)");
        }
        if (required.isEmpty()) {
            root.remove("required");
        }
        root.put("additionalProperties", false);
        return root;
    }

    @Override
    public String name() {
        return name;
    }

    @Override
    public String description() {
        return description;
    }

    @Override
    public JsonNode inputSchema() {
        return schema;
    }

    @Override
    public String execute(JsonNode input, String bearerToken) {
        JsonNode in = input;
        String resolvedPath = path;
        if (path.contains("{id}")) {
            String id = text(in, "id");
            if (id == null) {
                throw new IllegalArgumentException("Thiếu tham số id");
            }
            resolvedPath = path.replace("{id}", parseUuid("id", id).toString());
        }
        Map<String, String> query = new LinkedHashMap<>();
        for (Param p : params) {
            String value = text(in, p.name());
            if (value == null) {
                if (p.required()) {
                    throw new IllegalArgumentException("Thiếu tham số " + p.name());
                }
                continue;
            }
            query.put(p.name(), validate(p, value));
        }
        if (paged) {
            query.put("limit", Integer.toString(limit(in)));
        }
        return client.get(baseUrl, resolvedPath, query, bearerToken);
    }

    private static String text(JsonNode in, String field) {
        if (in == null || !in.hasNonNull(field)) {
            return null;
        }
        String value = in.get(field).asString("").trim();
        return value.isEmpty() ? null : value;
    }

    private static int limit(JsonNode in) {
        if (in == null || !in.hasNonNull("limit")) {
            return MAX_LIMIT;
        }
        int requested = in.get("limit").asInt(MAX_LIMIT);
        return Math.max(1, Math.min(requested, MAX_LIMIT));
    }

    private static UUID parseUuid(String field, String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Tham số " + field + " phải là UUID");
        }
    }

    private static String validate(Param p, String value) {
        switch (p.kind()) {
            case UUID -> parseUuid(p.name(), value);
            case DATE -> require(isDate(value), p, "dạng yyyy-MM-dd");
            case CURRENCY -> require(CURRENCY.matcher(value).matches(), p, "là mã tiền tệ 3 chữ in hoa");
            case ENUM -> require(p.values().contains(value), p, "thuộc " + p.values());
            case TEXT -> require(value.length() <= 100, p, "tối đa 100 ký tự");
        }
        return value;
    }

    private static boolean isDate(String value) {
        try {
            LocalDate.parse(value);
            return true;
        } catch (DateTimeParseException ex) {
            return false;
        }
    }

    private static void require(boolean ok, Param p, String rule) {
        if (!ok) {
            throw new IllegalArgumentException("Tham số " + p.name() + " phải " + rule);
        }
    }
}
