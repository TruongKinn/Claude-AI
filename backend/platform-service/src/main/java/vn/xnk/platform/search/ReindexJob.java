package vn.xnk.platform.search;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import net.javacrumbs.shedlock.core.LockConfiguration;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.core.SimpleLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.core.task.TaskExecutor;
import org.springframework.stereotype.Component;
import vn.xnk.common.util.Ids;

/**
 * Job {@code reindex-opensearch}: xóa và tạo lại mọi chỉ mục từ {@code platform.search_document} (R16, R21).
 * Không chạy trùng: khóa ShedLock trong PostgreSQL giữ cho đến khi job xong, trên mọi instance.
 */
@Component
public class ReindexJob {

    public static final String NAME = "reindex-opensearch";

    static final int PAGE_SIZE = 500;
    private static final Duration LOCK_MAX = Duration.ofMinutes(30);

    private static final Logger log = LoggerFactory.getLogger(ReindexJob.class);

    private final LockProvider lockProvider;
    private final SearchDocumentRepository documents;
    private final SearchIndexStateRepository states;
    private final SearchIndexer indexer;
    private final TaskExecutor executor;

    public ReindexJob(LockProvider lockProvider, SearchDocumentRepository documents,
            SearchIndexStateRepository states, SearchIndexer indexer,
            @Qualifier("platformTaskExecutor") TaskExecutor executor) {
        this.lockProvider = lockProvider;
        this.documents = documents;
        this.states = states;
        this.indexer = indexer;
        this.executor = executor;
    }

    /**
     * Bắt đầu job nếu không có job nào đang chạy trên bất kỳ instance nào. Trả {@code empty} nếu đang bận.
     * Việc dựng lại chạy nền; khóa được nhả khi xong dù thành công hay lỗi.
     */
    public Optional<UUID> start() {
        Optional<SimpleLock> lock = lockProvider.lock(new LockConfiguration(Instant.now(), NAME, LOCK_MAX,
                Duration.ZERO));
        if (lock.isEmpty()) {
            return Optional.empty();
        }
        UUID jobId = Ids.newUuidV7();
        executor.execute(() -> {
            try {
                rebuild();
            } catch (IOException | RuntimeException ex) {
                log.error("Dựng lại OpenSearch thất bại (job {})", jobId, ex);
            } finally {
                lock.get().unlock();
            }
        });
        return Optional.of(jobId);
    }

    /** Dựng lại đồng bộ (dùng bởi job và bởi test). */
    void rebuild() throws IOException {
        indexer.recreateAll();
        int page = 0;
        Page<SearchDocument> chunk;
        do {
            chunk = documents.findAll(PageRequest.of(page++, PAGE_SIZE, Sort.by("id")));
            Map<String, java.util.List<SearchDocument>> byIndex = chunk.getContent().stream()
                    .collect(Collectors.groupingBy(d -> IndexMappings.indexFor(d.getDocType())));
            for (Map.Entry<String, java.util.List<SearchDocument>> entry : byIndex.entrySet()) {
                indexer.bulk(entry.getKey(), entry.getValue());
            }
        } while (chunk.hasNext());
        indexer.refreshAll();

        Instant now = Instant.now();
        for (String index : IndexMappings.ALL) {
            SearchIndexState state = states.findById(index).orElseGet(() -> new SearchIndexState(index));
            state.touchReindex(now);
            states.save(state);
        }
    }
}
