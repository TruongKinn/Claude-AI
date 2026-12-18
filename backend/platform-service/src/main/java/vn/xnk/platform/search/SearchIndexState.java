package vn.xnk.platform.search;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** Trạng thái đồng bộ của một chỉ mục OpenSearch (data-model.md mục 5). */
@Entity
@Table(name = "search_index_state")
public class SearchIndexState {

    @Id
    @Column(name = "index_name", nullable = false, length = 64)
    private String indexName;

    @Column(name = "last_event_at")
    private Instant lastEventAt;

    @Column(name = "last_reindex_at")
    private Instant lastReindexAt;

    protected SearchIndexState() {
        // Dành cho JPA.
    }

    public SearchIndexState(String indexName) {
        this.indexName = indexName;
    }

    public void touchEvent(Instant at) {
        this.lastEventAt = at;
    }

    public void touchReindex(Instant at) {
        this.lastReindexAt = at;
    }

    public String getIndexName() {
        return indexName;
    }

    public Instant getLastEventAt() {
        return lastEventAt;
    }

    public Instant getLastReindexAt() {
        return lastReindexAt;
    }
}
