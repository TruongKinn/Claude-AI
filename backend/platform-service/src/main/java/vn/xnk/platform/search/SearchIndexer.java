package vn.xnk.platform.search;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import org.opensearch.client.opensearch.OpenSearchClient;
import org.opensearch.client.opensearch._types.query_dsl.Query;
import org.opensearch.client.opensearch.core.BulkResponse;
import org.opensearch.client.opensearch.core.bulk.BulkOperation;
import org.springframework.stereotype.Component;

/**
 * Thao tác ghi chỉ mục OpenSearch: tạo chỉ mục theo ánh xạ, ghi từng tài liệu, và ghi hàng loạt khi dựng lại.
 * Tài liệu gửi lên là bản phẳng của {@link SearchDocument} (không có dữ liệu nhạy cảm như mã số thuế).
 */
@Component
public class SearchIndexer {

    /** Hình dạng tài liệu trong OpenSearch. */
    public record IndexedDocument(String id, String docType, String branchId, String partnerId, String currency,
            String no, String title, String body, String status, String updatedAt) {

        static IndexedDocument of(SearchDocument d) {
            return new IndexedDocument(d.getId().toString(), d.getDocType(),
                    d.getBranchId() == null ? null : d.getBranchId().toString(),
                    d.getPartnerId() == null ? null : d.getPartnerId().toString(),
                    d.getCurrency(), d.getNo(), d.getTitle(), d.getBody(), d.getStatus(),
                    d.getUpdatedAt().toString());
        }
    }

    private final OpenSearchClient client;
    private final AtomicBoolean ready = new AtomicBoolean(false);

    public SearchIndexer(OpenSearchClient client) {
        this.client = client;
    }

    /** Tạo các chỉ mục còn thiếu; chỉ kiểm một lần cho đến khi dựng lại. */
    public void ensureIndices() throws IOException {
        if (ready.get()) {
            return;
        }
        for (String name : IndexMappings.ALL) {
            if (!client.indices().exists(e -> e.index(name)).value()) {
                client.indices().create(c -> c.index(name).mappings(IndexMappings.typeMapping()));
            }
        }
        ready.set(true);
    }

    public void index(SearchDocument doc) throws IOException {
        ensureIndices();
        client.index(i -> i.index(IndexMappings.indexFor(doc.getDocType())).id(doc.getId().toString())
                .document(IndexedDocument.of(doc)));
    }

    /** Xóa và tạo lại toàn bộ chỉ mục theo ánh xạ (bước đầu của dựng lại). */
    public void recreateAll() throws IOException {
        for (String name : IndexMappings.ALL) {
            if (client.indices().exists(e -> e.index(name)).value()) {
                client.indices().delete(d -> d.index(name));
            }
            client.indices().create(c -> c.index(name).mappings(IndexMappings.typeMapping()));
        }
        ready.set(true);
    }

    public void bulk(String index, List<SearchDocument> docs) throws IOException {
        if (docs.isEmpty()) {
            return;
        }
        List<BulkOperation> operations = docs.stream()
                .map(d -> BulkOperation.of(b -> b.index(i -> i.index(index).id(d.getId().toString())
                        .document(IndexedDocument.of(d)))))
                .toList();
        BulkResponse response = client.bulk(b -> b.operations(operations));
        if (response.errors()) {
            throw new IllegalStateException("Ghi hàng loạt vào " + index + " có lỗi");
        }
    }

    public void refreshAll() throws IOException {
        client.indices().refresh(r -> r.index(IndexMappings.ALL));
    }

    /** Truy vấn một chỉ mục theo đếm; dùng cho kiểm tra và giám sát. */
    public long count(String index) throws IOException {
        return client.count(c -> c.index(index).query(Query.of(q -> q.matchAll(m -> m)))).count();
    }
}
