package vn.xnk.platform.documentcheck;

import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.JsonNode;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.documentcheck.CheckTypes.Kind;

/**
 * Một lời gọi trích dữ liệu tới một nhà cung cấp AI: không công cụ, không hội thoại, trả JSON theo lược đồ. Khóa, nội
 * dung chứng từ và thân phản hồi không bao giờ vào log hay thông báo lỗi.
 */
abstract class DocumentExtractor {

    static final int MAX_OUTPUT_TOKENS = 32_768;

    private static final Logger LOG = LoggerFactory.getLogger(DocumentExtractor.class);

    private final RestClient restClient;

    DocumentExtractor(RestClient.Builder builder, DocumentCheckProperties properties) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(properties.timeout());
        this.restClient = builder.requestFactory(factory).build();
    }

    /** Trùng mã của ModelClient tương ứng ({@code claude}, {@code gemini}). */
    abstract String providerId();

    /** Dung lượng ảnh gốc tối đa nhà cung cấp nhận. */
    abstract int maxImageBytes();

    /**
     * @return JSON do model trả, hoặc rỗng khi model từ chối, bị cắt giữa chừng hay không trả nội dung
     * @throws ApiException DEPENDENCY_UNAVAILABLE khi không gọi được nhà cung cấp
     */
    abstract Optional<String> extract(Kind kind, DocumentContent content);

    final JsonNode post(String url, Map<String, String> headers, Map<String, Object> body) {
        JsonNode reply;
        try {
            reply = restClient.post()
                    .uri(url)
                    .headers(h -> headers.forEach(h::set))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException ex) {
            LOG.warn("Trích dữ liệu chứng từ qua {} thất bại: HTTP {}", providerId(), ex.getStatusCode().value());
            throw unavailable();
        } catch (RestClientException ex) {
            LOG.warn("Trích dữ liệu chứng từ qua {} thất bại: {}", providerId(), ex.getClass().getSimpleName());
            throw unavailable();
        }
        if (reply == null) {
            throw unavailable();
        }
        return reply;
    }

    private static ApiException unavailable() {
        return new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Dịch vụ AI tạm thời không khả dụng");
    }
}
