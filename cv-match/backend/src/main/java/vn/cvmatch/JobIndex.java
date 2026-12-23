package vn.cvmatch;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.stereotype.Component;

@Component
public class JobIndex {
    /** Model e5 cần tiền tố khác nhau cho đoạn lưu và câu hỏi. */
    private static final String PASSAGE = "passage: ";
    private static final String QUERY = "query: ";

    public record Passage(String id, UUID jobId, String title, String text) {}

    private final VectorStore store;

    public JobIndex(VectorStore store) {
        this.store = store;
    }

    public void add(JobPosting job) {
        store.add(Chunker.split(job.content()).stream()
                .map(chunk -> new Document(PASSAGE + chunk,
                        Map.of("jobId", job.id().toString(), "title", job.title())))
                .toList());
    }

    public void remove(UUID jobId) {
        store.delete("jobId == '" + jobId + "'");
    }

    public List<Passage> search(String question, int topK) {
        return store.similaritySearch(SearchRequest.builder().query(QUERY + question).topK(topK).build()).stream()
                .map(d -> new Passage(d.getId(), UUID.fromString((String) d.getMetadata().get("jobId")),
                        (String) d.getMetadata().get("title"), d.getText().substring(PASSAGE.length())))
                .toList();
    }
}
