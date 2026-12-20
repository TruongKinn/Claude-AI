package vn.xnk.platform.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

class DownstreamClientTest {

    private static final String BASE = "http://trade.test";
    private static final String TOKEN = "jwt-secret-token";

    @Test
    void sendsBearerTokenAndQuery() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(BASE + "/api/trade/v1/orders?status=APPROVED&limit=20"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer " + TOKEN))
                .andRespond(withSuccess("{\"items\":[]}", MediaType.APPLICATION_JSON));
        Map<String, String> query = new LinkedHashMap<>();
        query.put("status", "APPROVED");
        query.put("limit", "20");

        String body = new DownstreamClient(builder.build()).get(BASE, "/api/trade/v1/orders", query, TOKEN);

        assertThat(body).isEqualTo("{\"items\":[]}");
        server.verify();
    }

    @Test
    void deniedStatusesBecomeDownstreamDeniedException() {
        for (HttpStatus status : new HttpStatus[] {HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND}) {
            RestClient.Builder builder = RestClient.builder();
            MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
            server.expect(requestTo(BASE + "/x")).andRespond(withStatus(status).body("chi tiết nhạy cảm"));

            assertThatThrownBy(() -> new DownstreamClient(builder.build()).get(BASE, "/x", Map.of(), TOKEN))
                    .isInstanceOfSatisfying(DownstreamDeniedException.class,
                            ex -> {
                                assertThat(ex.status()).isEqualTo(status.value());
                                assertThat(ex.getMessage()).doesNotContain("nhạy cảm").doesNotContain(TOKEN);
                            });
        }
    }

    @Test
    void serverErrorBecomesDependencyUnavailable() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(BASE + "/x")).andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertThatThrownBy(() -> new DownstreamClient(builder.build()).get(BASE, "/x", Map.of(), TOKEN))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
    }

    @Test
    void otherClientErrorsBecomeIllegalArgumentWithoutBody() {
        for (HttpStatus status : new HttpStatus[] {HttpStatus.BAD_REQUEST, HttpStatus.CONFLICT,
                HttpStatus.UNPROCESSABLE_CONTENT, HttpStatus.TOO_MANY_REQUESTS}) {
            RestClient.Builder builder = RestClient.builder();
            MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
            server.expect(requestTo(BASE + "/x")).andRespond(withStatus(status).body("chi tiết nhạy cảm"));

            assertThatThrownBy(() -> new DownstreamClient(builder.build()).get(BASE, "/x", Map.of(), TOKEN))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessage("Service đích từ chối tham số (HTTP " + status.value() + ")");
        }
    }

    @Test
    void ioErrorBecomesDependencyUnavailable() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(BASE + "/x")).andRespond(request -> {
            throw new java.net.SocketTimeoutException("read timed out");
        });

        assertThatThrownBy(() -> new DownstreamClient(builder.build()).get(BASE, "/x", Map.of(), TOKEN))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.DEPENDENCY_UNAVAILABLE));
    }
}
