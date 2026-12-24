package vn.cvmatch;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
public class ClassifierClient {
    private static final int BATCH = 500;

    record Labels(List<String> labels) {}

    private final RestClient client;

    @Autowired
    public ClassifierClient(@Value("${cvmatch.classifier.url:http://127.0.0.1:8096}") String url) {
        this(url, Duration.ofSeconds(10));
    }

    ClassifierClient(String url, Duration timeout) {
        // uvicorn không nhận nâng cấp h2c, nên ép HTTP/1.1.
        var factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(timeout).build());
        factory.setReadTimeout(timeout);
        this.client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }

    public List<String> classify(List<String> sentences) {
        var labels = new ArrayList<String>();
        for (int from = 0; from < sentences.size(); from += BATCH) {
            var batch = sentences.subList(from, Math.min(from + BATCH, sentences.size()));
            try {
                var reply = client.post().uri("/classify").body(Map.of("sentences", batch))
                        .retrieve().body(Labels.class);
                if (reply == null || reply.labels() == null || reply.labels().size() != batch.size()) {
                    throw unavailable();
                }
                labels.addAll(reply.labels());
            } catch (RestClientException e) {
                throw unavailable();
            }
        }
        return labels;
    }

    private static ApiException unavailable() {
        return new ApiException(503, "CLASSIFIER_UNAVAILABLE", "Dịch vụ phân loại không phản hồi đúng.");
    }
}
