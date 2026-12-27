package vn.xnk.platform.documentcheck;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.AssistantProperties;
import vn.xnk.platform.assistant.DownstreamClient;
import vn.xnk.platform.assistant.DownstreamDeniedException;
import vn.xnk.platform.assistant.ModelClient;
import vn.xnk.platform.assistant.ModelClientRegistry;
import vn.xnk.platform.documentcheck.CheckTypes.Code;
import vn.xnk.platform.documentcheck.CheckTypes.Extraction;
import vn.xnk.platform.documentcheck.CheckTypes.Finding;
import vn.xnk.platform.documentcheck.CheckTypes.Kind;
import vn.xnk.platform.documentcheck.CheckTypes.OrderData;
import vn.xnk.platform.documentcheck.CheckTypes.OrderLine;
import vn.xnk.platform.documentcheck.CheckTypes.Outcome;
import vn.xnk.platform.documentcheck.CheckTypes.Result;
import vn.xnk.platform.documentcheck.CheckTypes.Severity;
import vn.xnk.platform.documentcheck.DocumentCheckStore.RunInfo;
import vn.xnk.platform.documentcheck.DocumentCheckStore.View;

/**
 * Điều phối một lần đối chiếu (thiết kế F5): đọc chứng từ, đơn hàng và tệp bằng JWT của chính người gọi, nhờ AI trích
 * dữ liệu, rồi so bằng {@link DocumentComparator}. Kết quả chỉ để tham khảo: không gọi API ghi nào của service khác nên
 * không thể đổi trạng thái chứng từ.
 */
@Service
public class DocumentCheckService {

    private static final int MAX_NAME_LOOKUPS = 20;
    private static final Extraction NOTHING = new Extraction(null, null, null, List.of());

    private final DocumentCheckProperties properties;
    private final AssistantProperties assistant;
    private final ModelClientRegistry models;
    private final Map<String, DocumentExtractor> extractors;
    private final DownstreamClient downstream;
    private final DocumentFileFetcher files;
    private final DocumentCheckStore store;
    private final ObjectMapper json;

    DocumentCheckService(DocumentCheckProperties properties, AssistantProperties assistant,
            ModelClientRegistry models, List<DocumentExtractor> extractors, DownstreamClient downstream,
            DocumentFileFetcher files, DocumentCheckStore store, ObjectMapper json) {
        this.properties = properties;
        this.assistant = assistant;
        this.models = models;
        this.extractors = extractors.stream()
                .collect(Collectors.toMap(DocumentExtractor::providerId, Function.identity()));
        this.downstream = downstream;
        this.files = files;
        this.store = store;
        this.json = json;
    }

    /** Dùng được khi công tắc bật và có ít nhất một nhà cung cấp có khóa. */
    public boolean enabled() {
        return properties.enabled() && models.defaultProviderId() != null;
    }

    /** Lịch sử đối chiếu; hỏi lại logistics trước để người không còn quyền xem chứng từ không đọc được kết quả. */
    public List<View> history(AccessContext ctx, String token, UUID documentId) {
        document(token, documentId);
        return store.history(documentId).stream().map(view -> visibleTo(ctx, view)).toList();
    }

    public View run(AccessContext ctx, String token, UUID documentId, String provider) {
        return visibleTo(ctx, check(ctx, token, documentId, provider));
    }

    /** Giá trị của đơn hàng chỉ dành cho người có {@code order:read}. */
    private static View visibleTo(AccessContext ctx, View view) {
        return ctx.hasPermission("order:read") ? view : OrderValueRedactor.redact(view);
    }

    private View check(AccessContext ctx, String token, UUID documentId, String provider) {
        if (!enabled()) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE,
                    "Tính năng AI đối chiếu chứng từ đang tắt hoặc chưa được cấu hình");
        }
        if (documentId == null) {
            throw invalid("documentId", "Bắt buộc chọn chứng từ");
        }
        ModelClient model = resolveModel(provider);
        DocumentExtractor extractor = extractors.get(model.id());

        JsonNode document = document(token, documentId);
        Kind kind = kindOf(document);
        int version = document.path("currentVersion").asInt(0);
        UUID fileId = latestCleanFile(document, version);
        UUID orderId = uuid(document, "orderId");
        // Đọc đơn trước khi tải tệp: không có quyền xem đơn thì không gì được gửi ra ngoài.
        OrderData order = order(token, orderId);
        DocumentContent content = content(token, documentId, fileId, extractor);

        RunInfo run = new RunInfo(ctx.userId(), documentId, version, kind, orderId, uuid(document, "branchId"),
                uuid(document, "partnerId"), model.id(), model.modelName());
        Optional<String> reply;
        try {
            reply = extractor.extract(kind, content);
        } catch (RuntimeException ex) {
            store.recordFailure(run);
            throw ex;
        }
        Optional<Extraction> extraction = reply.flatMap(text -> ExtractionParser.parse(json, text));
        if (extraction.isEmpty()) {
            return store.save(run, NOTHING, new Outcome(Result.INCONCLUSIVE, List.of(new Finding(Severity.WARNING,
                    Code.UNREADABLE, "document", null, null, "AI không trích được dữ liệu từ chứng từ này"))));
        }
        Outcome outcome = DocumentComparator.compare(kind, extraction.get(),
                withProductNames(token, extraction.get(), order), store.latestLines(orderId, kind.other()));
        return store.save(run, extraction.get(), outcome);
    }

    private ModelClient resolveModel(String provider) {
        try {
            return models.resolve(provider);
        } catch (ApiException ex) {
            if (ex.getCode() == ErrorCode.BAD_REQUEST) {
                throw invalid("provider", "Nhà cung cấp không tồn tại hoặc chưa có khóa API");
            }
            throw ex;
        }
    }

    // ---- Đọc dữ liệu bằng JWT của người gọi ----

    private JsonNode document(String token, UUID documentId) {
        return get(assistant.logisticsBaseUrl(), "/api/logistics/v1/documents/" + documentId, Map.of(), token);
    }

    private static Kind kindOf(JsonNode document) {
        String type = document.path("type").asString("");
        for (Kind kind : Kind.values()) {
            if (kind.name().equals(type)) {
                return kind;
            }
        }
        throw new ApiException(ErrorCode.VALIDATION_ERROR,
                "Chỉ đối chiếu được hóa đơn thương mại và phiếu đóng gói");
    }

    /**
     * Tệp mới nhất của phiên bản hiện tại (logistics trả theo thứ tự tải lên tăng dần). Tệp đó chưa quét xong hoặc bị
     * nhiễm thì từ chối, không lặng lẽ đọc tệp sạch cũ hơn: kết quả sẽ nói về nội dung đã bị thay.
     */
    private static UUID latestCleanFile(JsonNode document, int version) {
        JsonNode latest = null;
        for (JsonNode file : document.path("files")) {
            if (file.path("version").asInt(-1) == version) {
                latest = file;
            }
        }
        if (latest == null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Phiên bản hiện tại của chứng từ chưa có tệp nào");
        }
        switch (latest.path("scanStatus").asString("")) {
            case "CLEAN" -> {
                // Đọc được.
            }
            case "INFECTED" -> throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Tệp mới nhất của chứng từ bị phát hiện mã độc nên không thể đối chiếu");
            default -> throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Tệp mới nhất của chứng từ đang được quét mã độc, hãy thử lại sau");
        }
        if (latest.path("sizeBytes").asLong(0) > DocumentFileFetcher.MAX_BYTES) {
            throw DocumentFileFetcher.tooLarge();
        }
        return uuid(latest, "id");
    }

    private OrderData order(String token, UUID orderId) {
        JsonNode order = get(assistant.tradeBaseUrl(), "/api/trade/v1/orders/" + orderId, Map.of(), token);
        List<OrderLine> lines = new ArrayList<>();
        for (JsonNode line : order.path("lines")) {
            lines.add(new OrderLine(line.path("productSku").asString(null), null, decimal(line, "quantity"),
                    decimal(line, "unitPrice"), decimal(line, "lineTotal")));
        }
        return new OrderData(order.path("currency").asString(""), decimal(order, "totalAmount"), lines);
    }

    private DocumentContent content(String token, UUID documentId, UUID fileId, DocumentExtractor extractor) {
        JsonNode link = get(assistant.logisticsBaseUrl(),
                "/api/logistics/v1/documents/" + documentId + "/files/" + fileId + "/download-url", Map.of(), token);
        DocumentContent content = DocumentContent.of(files.fetch(link.path("url").asString("")))
                .orElseThrow(() -> new ApiException(ErrorCode.VALIDATION_ERROR,
                        "Không đọc được tệp: chỉ hỗ trợ PDF, PNG, JPEG và XLSX không quá lớn"));
        if (content instanceof DocumentContent.Binary b && b.isImage()
                && b.bytes().length > extractor.maxImageBytes()) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR,
                    "Ảnh quá lớn với nhà cung cấp AI đã chọn; hãy dùng PDF hoặc ảnh nhỏ hơn");
        }
        return content;
    }

    /**
     * Tra tên sản phẩm ở master cho các dòng chưa ghép được bằng SKU, để ghép theo mô tả. Chỉ là bổ trợ: thiếu quyền
     * {@code product:read} hoặc master lỗi thì so tiếp không có tên.
     */
    private OrderData withProductNames(String token, Extraction extraction, OrderData order) {
        Map<String, String> names = new HashMap<>();
        DocumentComparator.unmatched(extraction, order).stream().map(OrderLine::sku)
                .filter(sku -> sku != null && !sku.isBlank()).limit(MAX_NAME_LOOKUPS)
                .forEach(sku -> productName(token, sku).ifPresent(name -> names.put(sku, name)));
        if (names.isEmpty()) {
            return order;
        }
        return new OrderData(order.currency(), order.total(), order.lines().stream()
                .map(l -> new OrderLine(l.sku(), names.get(l.sku()), l.quantity(), l.unitPrice(), l.lineTotal()))
                .toList());
    }

    private Optional<String> productName(String token, String sku) {
        try {
            JsonNode page = get(assistant.masterBaseUrl(), "/api/master/v1/products", Map.of("q", sku, "limit", "20"),
                    token);
            for (JsonNode product : page.path("items")) {
                if (sku.equalsIgnoreCase(product.path("sku").asString(""))) {
                    return Optional.ofNullable(product.path("name").asString(null));
                }
            }
            return Optional.empty();
        } catch (ApiException ex) {
            return Optional.empty();
        }
    }

    private JsonNode get(String baseUrl, String path, Map<String, String> query, String token) {
        String body;
        try {
            body = downstream.get(baseUrl, path, query, token);
        } catch (DownstreamDeniedException ex) {
            throw switch (ex.status()) {
                case 401 -> new ApiException(ErrorCode.UNAUTHENTICATED, "Phiên đăng nhập đã hết hạn");
                case 403 -> new ApiException(ErrorCode.ACCESS_DENIED, "Không có quyền xem chứng từ hoặc đơn hàng");
                default -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy chứng từ hoặc đơn hàng");
            };
        } catch (IllegalArgumentException ex) {
            // 4xx khác, ví dụ tệp vừa bị đổi trạng thái quét giữa hai lời gọi.
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Chứng từ hiện chưa thể đối chiếu, hãy thử lại");
        }
        try {
            JsonNode node = body == null ? null : json.readTree(body);
            if (node != null && node.isObject()) {
                return node;
            }
        } catch (JacksonException ex) {
            // Xử lý chung bên dưới; không đưa nội dung phản hồi vào lỗi.
        }
        throw badReply();
    }

    private static UUID uuid(JsonNode node, String field) {
        try {
            return UUID.fromString(node.path(field).asString(""));
        } catch (IllegalArgumentException ex) {
            throw badReply();
        }
    }

    private static BigDecimal decimal(JsonNode node, String field) {
        String value = node.path(field).asString(null);
        try {
            return value == null ? null : new BigDecimal(value);
        } catch (NumberFormatException ex) {
            throw badReply();
        }
    }

    private static ApiException badReply() {
        return new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Dịch vụ dữ liệu trả lời không hợp lệ");
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
