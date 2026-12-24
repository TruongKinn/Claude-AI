package vn.cvmatch;

import java.util.ArrayList;
import java.util.List;
import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.Embedding;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.embedding.EmbeddingRequest;
import org.springframework.ai.embedding.EmbeddingResponse;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

@TestConfiguration(proxyBeanMethods = false)
class TestInfra {
    /** Văn bản model giả đã nhận, để kiểm tiền tố của e5. */
    static final List<String> embedded = new ArrayList<>();

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer(
                DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"));
    }

    @Bean
    EmbeddingModel embeddingModel() {
        return new EmbeddingModel() {
            @Override public EmbeddingResponse call(EmbeddingRequest request) {
                var out = new ArrayList<Embedding>();
                for (var text : request.getInstructions()) {
                    out.add(new Embedding(vector(text), out.size()));
                }
                return new EmbeddingResponse(out);
            }

            @Override public float[] embed(Document document) {
                return vector(document.getText());
            }

            @Override public int dimensions() {
                return 384;
            }
        };
    }

    /** Túi từ băm vào 384 ô: đủ để câu chung từ thì gần nhau. */
    private static float[] vector(String text) {
        embedded.add(text);
        var v = new float[384];
        for (var word : text.toLowerCase().replaceFirst("^(passage|query): ", "").split("\\W+")) {
            v[Math.floorMod(word.hashCode(), 384)] += 1;
        }
        v[0] += 0.01f;
        return v;
    }
}
