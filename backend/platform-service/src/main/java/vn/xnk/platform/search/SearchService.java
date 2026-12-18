package vn.xnk.platform.search;

import java.io.IOException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.opensearch.client.opensearch.OpenSearchClient;
import org.opensearch.client.opensearch._types.FieldValue;
import org.opensearch.client.json.JsonData;
import org.opensearch.client.opensearch._types.query_dsl.BoolQuery;
import org.opensearch.client.opensearch._types.query_dsl.RangeQuery;
import org.opensearch.client.opensearch._types.query_dsl.Query;
import org.opensearch.client.opensearch.core.SearchRequest;
import org.opensearch.client.opensearch.core.SearchResponse;
import org.opensearch.client.opensearch.core.search.Hit;
import org.springframework.stereotype.Service;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.Realm;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.platform.search.SearchIndexer.IndexedDocument;

/**
 * Tìm kiếm toàn văn trên chỉ mục OpenSearch (FR-026, R16). Mọi truy vấn đi qua {@link #scopeQuery}: bộ lọc phạm vi
 * được thêm vào đây và chỉ ở đây, nên không truy vấn nào thiếu nó. Quy tắc giống {@link ScopeSpecifications}:
 * <ul>
 *   <li>nội bộ: lọc theo chi nhánh (không áp cho danh mục đối tác);</li>
 *   <li>đối tác bị giới hạn (cổng đối tác hoặc nội bộ có giới hạn đối tác): lọc theo {@code partnerId};</li>
 *   <li>đồng tiền: lọc theo {@code currency} (không áp cho danh mục đối tác);</li>
 *   <li>thiếu phạm vi bắt buộc: không trả kết quả nào.</li>
 * </ul>
 */
@Service
public class SearchService {

    static final List<String> ALL_TYPES = List.of("order", "document", "partner");
    private static final String PARTNER = "partner";

    public record SearchHit(String type, String id, String title, String status, List<String> highlights,
            Double score) {
    }

    public record SearchPage(List<SearchHit> items, boolean hasMore) {
    }

    private final OpenSearchClient client;

    public SearchService(OpenSearchClient client) {
        this.client = client;
    }

    public SearchPage search(AccessContext ctx, String text, List<String> docTypes, String status, LocalDate dateFrom,
            LocalDate dateTo, int offset, int size) {
        List<String> types = docTypes == null || docTypes.isEmpty() ? ALL_TYPES : docTypes;
        List<Query> filters = new ArrayList<>();
        filters.add(scopeQuery(ctx, types));
        if (status != null && !status.isBlank()) {
            filters.add(Query.of(q -> q.term(t -> t.field("status").value(FieldValue.of(status)))));
        }
        if (dateFrom != null || dateTo != null) {
            RangeQuery.Builder range = new RangeQuery.Builder().field("updatedAt");
            if (dateFrom != null) {
                range.gte(JsonData.of(dateFrom.toString()));
            }
            if (dateTo != null) {
                range.lt(JsonData.of(dateTo.plusDays(1).toString()));
            }
            RangeQuery rangeQuery = range.build();
            filters.add(Query.of(q -> q.range(rangeQuery)));
        }
        Query match = Query.of(q -> q.multiMatch(m -> m.query(text).fields("title^3", "no^2", "body")));
        BoolQuery bool = BoolQuery.of(b -> b.must(match).filter(filters));
        List<String> indices = types.stream().map(IndexMappings::indexFor).distinct().toList();

        try {
            SearchRequest request = SearchRequest.of(s -> s.index(indices).query(Query.of(q -> q.bool(bool)))
                    .from(offset).size(size + 1)
                    .highlight(h -> h.fields("title", f -> f)));
            SearchResponse<IndexedDocument> response = client.search(request, IndexedDocument.class);
            List<Hit<IndexedDocument>> hits = response.hits().hits();
            boolean more = hits.size() > size;
            List<SearchHit> items = hits.stream().limit(size).map(SearchService::toHit).toList();
            return new SearchPage(items, more);
        } catch (IOException ex) {
            throw new IllegalStateException("Không truy vấn được OpenSearch", ex);
        }
    }

    /** Bộ lọc phạm vi cho các loại tài liệu được yêu cầu. Thiếu phạm vi bắt buộc thì không khớp tài liệu nào. */
    Query scopeQuery(AccessContext ctx, Collection<String> types) {
        if (ScopeSpecifications.isDenyAll(ctx)) {
            return Query.of(q -> q.matchNone(m -> m));
        }
        List<Query> alternatives = new ArrayList<>();
        for (String type : types) {
            boolean partnerCatalogue = PARTNER.equals(type);
            List<Query> clauses = new ArrayList<>();
            clauses.add(Query.of(q -> q.term(t -> t.field("docType").value(FieldValue.of(type)))));
            if (ctx.realm() == Realm.INTERNAL && !partnerCatalogue) {
                clauses.add(terms("branchId", ctx.branchIds()));
            }
            if (!ctx.partnerIds().isEmpty()) {
                clauses.add(terms("partnerId", ctx.partnerIds()));
            }
            if (!ctx.currencies().isEmpty() && !partnerCatalogue) {
                clauses.add(terms("currency", ctx.currencies()));
            }
            alternatives.add(Query.of(q -> q.bool(b -> b.filter(clauses))));
        }
        return Query.of(q -> q.bool(b -> b.should(alternatives).minimumShouldMatch("1")));
    }

    private static Query terms(String field, Set<?> values) {
        List<FieldValue> list = values.stream().map(v -> FieldValue.of(v.toString())).toList();
        return Query.of(q -> q.terms(t -> t.field(field).terms(tt -> tt.value(list))));
    }

    private static SearchHit toHit(Hit<IndexedDocument> hit) {
        IndexedDocument doc = hit.source();
        Map<String, List<String>> highlight = hit.highlight();
        List<String> highlights = highlight == null ? List.of() : highlight.values().stream().flatMap(List::stream)
                .toList();
        return new SearchHit(doc.docType(), doc.id(), doc.title(), doc.status(), highlights, hit.score());
    }
}
