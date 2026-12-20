package vn.xnk.platform.assistant.tools;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.AssistantTool;
import vn.xnk.platform.assistant.AssistantTypes.DraftOrder;
import vn.xnk.platform.assistant.AssistantTypes.DraftOrderLine;
import vn.xnk.platform.assistant.DownstreamClient;

/**
 * Soạn NHÁP đơn hàng (chỉ đọc). Chỉ đọc hợp đồng APPROVED qua GET bằng token người dùng rồi ghép đối tượng nháp
 * khớp {@code OrderWrite}; không bao giờ gọi endpoint ghi, không lưu gì ở backend. Phân quyền, phạm vi chi nhánh
 * và đối tác do trade-service quyết định khi đọc hợp đồng. Thiếu giá thì để trống; trùng số hợp đồng thì liệt kê
 * ứng viên, không tự chọn.
 */
@Component
public class DraftOrderTool implements AssistantTool {

    static final int MAX_LINES = 50;
    private static final int MAX_PAGES = 5;
    private static final String CONTRACTS = "/api/trade/v1/contracts";
    private static final Pattern QUANTITY = Pattern.compile("^\\d{1,15}(\\.\\d{1,4})?$");
    private static final Pattern MONEY = Pattern.compile("^\\d{1,15}(\\.\\d{1,4})?$");
    private static final Pattern CURRENCY = Pattern.compile("^[A-Z]{3}$");

    private final DownstreamClient client;
    private final String tradeBaseUrl;
    private final ObjectMapper mapper;
    private final JsonNode schema;

    public DraftOrderTool(DownstreamClient client, AssistantProperties props, ObjectMapper mapper) {
        this.client = client;
        this.tradeBaseUrl = props.tradeBaseUrl();
        this.mapper = mapper;
        this.schema = buildSchema();
    }

    private JsonNode buildSchema() {
        ObjectNode root = mapper.createObjectNode();
        root.put("type", "object");
        ObjectNode props = root.putObject("properties");
        props.putObject("contractNo").put("type", "string").put("description", "Số hợp đồng (hợp đồng phải đã APPROVED)");
        props.putObject("contractId").put("type", "string").put("format", "uuid")
                .put("description", "Mã hợp đồng (UUID), dùng khi đã chọn từ danh sách ứng viên");
        props.putObject("orderDate").put("type", "string")
                .put("description", "Ngày đơn yyyy-MM-dd; bỏ trống thì lấy hôm nay");
        ObjectNode line = props.putObject("lines").put("type", "array").put("maxItems", MAX_LINES)
                .put("description", "Các dòng hàng (tối đa 50). Không bịa giá: thiếu thì bỏ trống unitPrice")
                .putObject("items");
        line.put("type", "object");
        ObjectNode lp = line.putObject("properties");
        lp.putObject("productId").put("type", "string").put("format", "uuid").put("description", "Mã sản phẩm (UUID)");
        lp.putObject("quantity").put("type", "string").put("description", "Số lượng, ví dụ 500 hoặc 2.5");
        lp.putObject("unitPrice").put("type", "string").put("description", "Đơn giá, ví dụ 12.5");
        lp.putObject("currency").put("type", "string").put("description", "Tiền tệ của dòng; phải trùng hợp đồng");
        line.put("additionalProperties", false);
        root.put("additionalProperties", false);
        return root;
    }

    @Override
    public String name() {
        return "draft_order";
    }

    @Override
    public String description() {
        return "Soạn NHÁP đơn hàng từ hợp đồng đã duyệt (chỉ đọc, không tạo đơn). Trả nháp kèm missingFields; "
                + "nếu nhiều hợp đồng trùng số thì trả danh sách ứng viên để hỏi người dùng. Không tự đoán giá.";
    }

    @Override
    public JsonNode inputSchema() {
        return schema;
    }

    @Override
    public String auditInput(String rawInput) {
        return "[draft_order: nội dung đã ẩn, độ dài=" + (rawInput == null ? 0 : rawInput.length()) + "]";
    }

    @Override
    public DraftOrder extractDraft(String output) {
        try {
            JsonNode draft = mapper.readTree(output).path("draft");
            if (!draft.isObject()) {
                return null;
            }
            return mapper.treeToValue(draft, DraftOrder.class);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    @Override
    public String execute(JsonNode input, String bearerToken) {
        // Kiểm tra toàn bộ tham số trước khi gọi mạng.
        String contractNo = text(input, "contractNo");
        String contractIdText = text(input, "contractId");
        UUID contractId = contractIdText == null ? null : uuid("contractId", contractIdText);
        if (contractNo != null && contractNo.length() > 100) {
            throw new IllegalArgumentException("Tham số contractNo tối đa 100 ký tự");
        }
        String orderDate = orderDate(input);
        List<ParsedLine> lines = parseLines(input);

        List<String> missing = new ArrayList<>();
        if (contractNo == null && contractId == null) {
            missing.add("contractNo");
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("missingFields", missing);
            out.put("message", "Cần số hợp đồng (hoặc mã hợp đồng) để soạn nháp; hãy hỏi người dùng.");
            return write(out);
        }

        JsonNode contract;
        if (contractId != null) {
            contract = parse(client.get(tradeBaseUrl, CONTRACTS + "/" + contractId, Map.of(), bearerToken));
        } else {
            List<JsonNode> matches = findByNumber(contractNo, bearerToken);
            if (matches.isEmpty()) {
                throw new IllegalArgumentException("Không tìm thấy hợp đồng APPROVED có số đã nêu");
            }
            if (matches.size() > 1) {
                return candidates(matches);
            }
            contract = matches.get(0);
        }
        if (!"APPROVED".equals(contract.path("status").asString(""))) {
            throw new IllegalArgumentException("Hợp đồng phải ở trạng thái APPROVED");
        }
        String currency = contract.path("currency").asString("");
        for (ParsedLine l : lines) {
            if (l.currency() != null && !l.currency().equals(currency)) {
                throw new IllegalArgumentException("Tiền tệ dòng hàng phải trùng tiền tệ hợp đồng (" + currency + ")");
            }
        }
        return write(Map.of("draft", build(contract, orderDate, currency, lines)));
    }

    private DraftOrder build(JsonNode contract, String orderDate, String currency, List<ParsedLine> lines) {
        List<String> missing = new ArrayList<>();
        if (lines.isEmpty()) {
            missing.add("lines");
        }
        List<DraftOrderLine> out = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        boolean totalKnown = !lines.isEmpty();
        for (ParsedLine l : lines) {
            if (l.productId() == null) {
                addOnce(missing, "productId");
            }
            if (l.quantity() == null) {
                addOnce(missing, "quantity");
            }
            if (l.unitPrice() == null) {
                addOnce(missing, "unitPrice");
            }
            String lineTotal = null;
            if (l.quantity() != null && l.unitPrice() != null) {
                BigDecimal t = new BigDecimal(l.quantity()).multiply(new BigDecimal(l.unitPrice()))
                        .setScale(4, RoundingMode.HALF_UP);
                total = total.add(t);
                lineTotal = t.toPlainString();
            } else {
                totalKnown = false;
            }
            out.add(new DraftOrderLine(l.productId(), l.quantity(), l.unitPrice(), lineTotal));
        }
        return new DraftOrder(contract.path("id").asString(null), contract.path("no").asString(null), orderDate,
                contract.path("partnerId").asString(null), contract.path("branchId").asString(null), currency,
                contract.path("direction").asString(null), out,
                totalKnown ? total.setScale(4, RoundingMode.HALF_UP).toPlainString() : null, missing);
    }

    private List<JsonNode> findByNumber(String contractNo, String bearerToken) {
        List<JsonNode> matches = new ArrayList<>();
        String cursor = null;
        for (int page = 0; page < MAX_PAGES; page++) {
            Map<String, String> query = new LinkedHashMap<>();
            query.put("status", "APPROVED");
            query.put("limit", "200");
            if (cursor != null) {
                query.put("cursor", cursor);
            }
            JsonNode body = parse(client.get(tradeBaseUrl, CONTRACTS, query, bearerToken));
            for (JsonNode item : body.path("items")) {
                if (contractNo.equalsIgnoreCase(item.path("no").asString("").trim())) {
                    matches.add(item);
                }
            }
            cursor = body.hasNonNull("nextCursor") ? body.get("nextCursor").asString(null) : null;
            if (cursor == null || cursor.isBlank()) {
                break;
            }
        }
        return matches;
    }

    private String candidates(List<JsonNode> matches) {
        List<Map<String, Object>> list = new ArrayList<>();
        for (JsonNode m : matches) {
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("id", m.path("id").asString(null));
            c.put("no", m.path("no").asString(null));
            c.put("partnerId", m.path("partnerId").asString(null));
            c.put("branchId", m.path("branchId").asString(null));
            c.put("currency", m.path("currency").asString(null));
            c.put("signedDate", m.path("signedDate").asString(null));
            list.add(c);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("candidates", list);
        out.put("message", "Có nhiều hợp đồng trùng số. Hãy hỏi người dùng chọn một, rồi gọi lại với contractId.");
        return write(out);
    }

    private record ParsedLine(String productId, String quantity, String unitPrice, String currency) {
    }

    private List<ParsedLine> parseLines(JsonNode input) {
        if (input == null || !input.hasNonNull("lines")) {
            return List.of();
        }
        JsonNode lines = input.get("lines");
        if (!lines.isArray()) {
            throw new IllegalArgumentException("Tham số lines phải là mảng");
        }
        if (lines.size() > MAX_LINES) {
            throw new IllegalArgumentException("Tối đa " + MAX_LINES + " dòng hàng");
        }
        List<ParsedLine> out = new ArrayList<>();
        for (JsonNode l : lines) {
            if (!l.isObject()) {
                throw new IllegalArgumentException("Mỗi dòng hàng phải là đối tượng");
            }
            String productId = null;
            if (l.hasNonNull("productId")) {
                productId = uuid("productId", l.get("productId").asString("").trim()).toString();
            }
            String quantity = pattern(l, "quantity", QUANTITY);
            String unitPrice = pattern(l, "unitPrice", MONEY);
            String currency = pattern(l, "currency", CURRENCY);
            out.add(new ParsedLine(productId, quantity, unitPrice, currency));
        }
        return out;
    }

    /** Vắng hoặc null thì coi là thiếu (null); có mặt mà sai mẫu thì từ chối. */
    private static String pattern(JsonNode line, String field, Pattern pattern) {
        if (!line.hasNonNull(field)) {
            return null;
        }
        JsonNode node = line.get(field);
        String value = node.isNumber() ? node.asString("") : node.asString("").trim();
        if (!pattern.matcher(value).matches()) {
            throw new IllegalArgumentException("Tham số " + field + " của dòng hàng không đúng định dạng");
        }
        return value;
    }

    private static String orderDate(JsonNode input) {
        String value = text(input, "orderDate");
        if (value == null) {
            return LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).toString();
        }
        try {
            return LocalDate.parse(value).toString();
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("Tham số orderDate phải dạng yyyy-MM-dd");
        }
    }

    private static String text(JsonNode in, String field) {
        if (in == null || !in.hasNonNull(field)) {
            return null;
        }
        String value = in.get(field).asString("").trim();
        return value.isEmpty() ? null : value;
    }

    private static UUID uuid(String field, String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Tham số " + field + " phải là UUID");
        }
    }

    private static void addOnce(List<String> list, String value) {
        if (!list.contains(value)) {
            list.add(value);
        }
    }

    private JsonNode parse(String json) {
        try {
            return mapper.readTree(json);
        } catch (JacksonException ex) {
            throw new IllegalArgumentException("Dữ liệu hợp đồng không đọc được");
        }
    }

    private String write(Object value) {
        return mapper.writeValueAsString(value);
    }
}
