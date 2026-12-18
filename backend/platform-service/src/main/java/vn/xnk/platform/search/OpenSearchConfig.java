package vn.xnk.platform.search;

import java.net.URI;
import org.apache.hc.client5.http.auth.AuthScope;
import org.apache.hc.client5.http.auth.UsernamePasswordCredentials;
import org.apache.hc.client5.http.impl.auth.BasicCredentialsProvider;
import org.apache.hc.core5.http.HttpHost;
import org.opensearch.client.json.jackson.JacksonJsonpMapper;
import org.opensearch.client.opensearch.OpenSearchClient;
import org.opensearch.client.transport.httpclient5.ApacheHttpClient5TransportBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Client OpenSearch (R16). Kết nối là lười: ứng dụng khởi động được cả khi OpenSearch chưa sẵn sàng. */
@Configuration(proxyBeanMethods = false)
public class OpenSearchConfig {

    @Bean
    public OpenSearchClient openSearchClient(@Value("${xnk.search.opensearch.uris}") String uris,
            @Value("${xnk.search.opensearch.username:}") String username,
            @Value("${xnk.search.opensearch.password:}") String password) {
        HttpHost[] hosts = java.util.Arrays.stream(uris.split(",")).map(String::trim)
                .map(OpenSearchConfig::toHost).toArray(HttpHost[]::new);
        ApacheHttpClient5TransportBuilder builder = ApacheHttpClient5TransportBuilder.builder(hosts)
                .setMapper(new JacksonJsonpMapper());
        BasicCredentialsProvider credentials = null;
        if (!username.isBlank()) {
            credentials = new BasicCredentialsProvider();
            credentials.setCredentials(new AuthScope(null, -1),
                    new UsernamePasswordCredentials(username, password.toCharArray()));
        }
        // Không nén phản hồi: với nút OpenSearch qua Docker trên Windows, yêu cầu có Accept-Encoding: gzip bị treo
        // tới socket timeout (đã kiểm chứng bằng probe). Băng thông nội bộ không đáng kể so với lỗi này.
        BasicCredentialsProvider finalCredentials = credentials;
        builder.setHttpClientConfigCallback(hc -> {
            hc.disableContentCompression();
            if (finalCredentials != null) {
                hc.setDefaultCredentialsProvider(finalCredentials);
            }
            return hc;
        });
        return new OpenSearchClient(builder.build());
    }

    private static HttpHost toHost(String uri) {
        URI parsed = URI.create(uri);
        return new HttpHost(parsed.getScheme(), parsed.getHost(), parsed.getPort());
    }
}
