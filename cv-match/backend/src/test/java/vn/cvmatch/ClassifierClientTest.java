package vn.cvmatch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import vn.cvmatch.Domain.Importance;

class ClassifierClientTest {
    private HttpServer server;
    private String sent;

    private ClassifierClient client(String reply, long delayMillis) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/classify", exchange -> {
            sent = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            try {
                Thread.sleep(delayMillis);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            var body = reply.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        return new ClassifierClient("http://127.0.0.1:" + server.getAddress().getPort(), Duration.ofMillis(500));
    }

    @AfterEach void stop() {
        server.stop(0);
    }

    @Test void keepsOnlyRequirementSentences() throws IOException {
        var extractor = new LocalRequirementExtractor(client("{\"labels\":[\"OTHER\",\"MUST\",\"NICE\"]}", 0));
        var result = extractor.extract("Giới thiệu công ty\n- Yêu cầu Java. Ưu tiên Kafka");
        assertThat(result.value()).extracting("skill", "importance").containsExactly(
                org.assertj.core.groups.Tuple.tuple("Yêu cầu Java.", Importance.MUST),
                org.assertj.core.groups.Tuple.tuple("Ưu tiên Kafka", Importance.NICE));
        assertThat(result.inputTokens()).isZero();
        assertThat(sent).contains("Giới thiệu công ty");
    }

    @Test void timeoutGivesClearError() throws IOException {
        var client = client("{\"labels\":[]}", 1500);
        assertThatThrownBy(() -> client.classify(List.of("a")))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.status()).isEqualTo(503);
                    assertThat(e.code()).isEqualTo("CLASSIFIER_UNAVAILABLE");
                });
    }

    @Test void wrongLabelCountIsAnError() throws IOException {
        var client = client("{\"labels\":[]}", 0);
        assertThatThrownBy(() -> client.classify(List.of("a"))).isInstanceOf(ApiException.class);
    }
}
