package vn.cvmatch;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Đo recall@5 với model embedding thật (tải từ huggingface.co), PGVector tạm. Không gọi AI. */
@Tag("eval")
@SpringBootTest
@Import(RetrievalEvalRunner.Database.class)
class RetrievalEvalRunner {
    record Question(String question, @com.fasterxml.jackson.annotation.JsonProperty("case") String expected) {}

    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods = false)
    static class Database {
        @org.springframework.context.annotation.Bean
        @org.springframework.boot.testcontainers.service.connection.ServiceConnection
        org.testcontainers.postgresql.PostgreSQLContainer postgres() {
            return new org.testcontainers.postgresql.PostgreSQLContainer(org.testcontainers.utility.DockerImageName
                    .parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"));
        }
    }

    @Autowired JobIndex index;

    @Test void run() throws IOException {
        var ids = new java.util.HashMap<String, UUID>();
        for (var c : EvalCase.loadAll()) {
            var id = UUID.randomUUID();
            ids.put(c.name(), id);
            index.add(new JobPosting(id, c.name(), c.jd(), Instant.now()));
        }
        var questions = JsonMapper.builder().build().readValue(
                Files.readString(Path.of("../eval/questions.json")), new TypeReference<List<Question>>() {});
        long hits = questions.stream().filter(q -> index.search(q.question(), 5).stream()
                .anyMatch(p -> p.jobId().equals(ids.get(q.expected())))).count();
        System.out.printf("RETRIEVAL recall@5=%.3f (%d/%d)%n", (double) hits / questions.size(), hits, questions.size());
    }
}
