package vn.xnk.platform.search;

import java.util.List;
import org.opensearch.client.opensearch._types.mapping.Property;
import org.opensearch.client.opensearch._types.mapping.TypeMapping;

/**
 * Tên chỉ mục và ánh xạ (R16). Mỗi loại tài liệu một chỉ mục: {@code orders}, {@code documents}, {@code partners}.
 * Trường phạm vi ({@code branchId}, {@code partnerId}, {@code currency}) là keyword để lọc chính xác.
 */
public final class IndexMappings {

    public static final String ORDERS = "orders";
    public static final String DOCUMENTS = "documents";
    public static final String PARTNERS = "partners";

    public static final List<String> ALL = List.of(ORDERS, DOCUMENTS, PARTNERS);

    private IndexMappings() {
    }

    public static String indexFor(String docType) {
        return switch (docType) {
            case "order" -> ORDERS;
            case "document" -> DOCUMENTS;
            case "partner" -> PARTNERS;
            default -> throw new IllegalArgumentException("Loại tìm kiếm không hỗ trợ: " + docType);
        };
    }

    public static TypeMapping typeMapping() {
        return new TypeMapping.Builder()
                .properties("id", keyword())
                .properties("docType", keyword())
                .properties("branchId", keyword())
                .properties("partnerId", keyword())
                .properties("currency", keyword())
                .properties("no", keyword())
                .properties("status", keyword())
                .properties("title", new Property.Builder().text(t -> t).build())
                .properties("body", new Property.Builder().text(t -> t).build())
                .properties("updatedAt", new Property.Builder().date(d -> d).build())
                .build();
    }

    private static Property keyword() {
        return new Property.Builder().keyword(k -> k).build();
    }
}
