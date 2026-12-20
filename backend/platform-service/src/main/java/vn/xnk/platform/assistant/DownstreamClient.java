package vn.xnk.platform.assistant;

import java.net.URI;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.util.UriComponentsBuilder;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Gọi GET sang trade/finance/logistics bằng chính JWT của người dùng; phân quyền và phạm vi chi nhánh do service
 * đích quyết định. Token và nội dung phản hồi lỗi không vào log hay thông báo lỗi.
 */
@Component
public class DownstreamClient {

    private static final Logger LOG = LoggerFactory.getLogger(DownstreamClient.class);

    private final RestClient restClient;

    @Autowired
    public DownstreamClient(RestClient.Builder builder, AssistantProperties properties) {
        this(builder.requestFactory(factory(properties)).build());
    }

    DownstreamClient(RestClient restClient) {
        this.restClient = restClient;
    }

    private static SimpleClientHttpRequestFactory factory(AssistantProperties properties) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(java.time.Duration.ofSeconds(5));
        factory.setReadTimeout(properties.timeout());
        return factory;
    }

    /** Trả thân JSON dạng chuỗi. 401/403/404 → {@link DownstreamDeniedException}; 4xx khác → {@link IllegalArgumentException};
     * 5xx, IO, timeout → DEPENDENCY_UNAVAILABLE. */
    public String get(String baseUrl, String path, Map<String, String> query, String bearerToken) {
        UriComponentsBuilder uri = UriComponentsBuilder.fromUriString(baseUrl + path);
        query.forEach(uri::queryParam);
        URI target = uri.build().encode().toUri();
        try {
            return restClient.get()
                    .uri(target)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + bearerToken)
                    .retrieve()
                    .body(String.class);
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            if (status == 401 || status == 403 || status == 404) {
                throw new DownstreamDeniedException(status);
            }
            LOG.warn("Gọi service {} thất bại: HTTP {}", path, status);
            if (status >= 400 && status < 500) {
                throw new IllegalArgumentException("Service đích từ chối tham số (HTTP " + status + ")");
            }
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Dịch vụ dữ liệu tạm thời không khả dụng");
        } catch (RestClientException ex) {
            LOG.warn("Gọi service {} thất bại: {}", path, ex.getClass().getSimpleName());
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Dịch vụ dữ liệu tạm thời không khả dụng");
        }
    }
}
