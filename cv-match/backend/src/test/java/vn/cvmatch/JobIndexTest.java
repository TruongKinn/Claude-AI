package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

@IntegrationTest
class JobIndexTest {
    @Autowired JobIndex index;
    @Autowired JdbcClient jdbc;
    private final JobPosting job = new JobPosting(UUID.randomUUID(), "Backend", "Need Kubernetes", Instant.now());

    @BeforeEach void clean() {
        jdbc.sql("delete from vector_store").update();
        TestInfra.embedded.clear();
        index.add(job);
    }

    @Test void searchReturnsJobMetadata() {
        assertThat(index.search("Kubernetes", 5)).singleElement().satisfies(p -> {
            assertThat(p.jobId()).isEqualTo(job.id());
            assertThat(p.title()).isEqualTo("Backend");
            assertThat(p.text()).isEqualTo("Need Kubernetes");
        });
    }

    @Test void removeDeletesAllChunks() {
        index.remove(job.id());
        assertThat(index.search("Kubernetes", 5)).isEmpty();
    }

    @Test void e5PrefixesApplied() {
        index.search("Kubernetes", 5);
        assertThat(TestInfra.embedded).contains("passage: Need Kubernetes", "query: Kubernetes");
    }
}
