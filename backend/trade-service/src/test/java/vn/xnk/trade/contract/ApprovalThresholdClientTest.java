package vn.xnk.trade.contract;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import vn.xnk.common.security.ServiceTokenProvider;
import vn.xnk.common.security.XnkSecurityProperties;

/**
 * Kiểm tra đường gọi ngưỡng duyệt: có người dùng thì đi endpoint thường bằng token người dùng; không có (job AI
 * chạy nền) thì đi endpoint nội bộ bằng token dịch vụ. Trước đây job nền không có token nên master trả 401.
 */
class ApprovalThresholdClientTest {

    private static final String MASTER = "http://master.test";
    private static final String BODY = """
            [{"currency":"USD","amount":"100000","effectiveFrom":"2026-01-01"}]
            """;

    private MockRestServiceServer server;
    private ApprovalThresholdClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        XnkSecurityProperties props = mock(XnkSecurityProperties.class);
        when(props.masterBaseUrl()).thenReturn(MASTER);
        ServiceTokenProvider tokens = mock(ServiceTokenProvider.class);
        when(tokens.token()).thenReturn("svc-token");
        client = new ApprovalThresholdClient(builder, props, tokens);
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void jobNenDungTokenDichVuVaEndpointNoiBo() {
        server.expect(requestTo(MASTER + "/internal/approval-thresholds"))
                .andExpect(header("Authorization", "Bearer svc-token"))
                .andRespond(withSuccess(BODY, MediaType.APPLICATION_JSON));

        Optional<BigDecimal> threshold = client.effectiveThreshold("USD", LocalDate.of(2026, 6, 1));

        server.verify();
        assertThat(threshold).contains(new BigDecimal("100000"));
    }

    @Test
    void coNguoiDungDungTokenNguoiDungVaEndpointThuong() {
        Jwt jwt = Jwt.withTokenValue("user-token").header("alg", "none").claim("sub", "user-1").build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));

        server.expect(requestTo(MASTER + "/api/master/v1/approval-thresholds"))
                .andExpect(header("Authorization", "Bearer user-token"))
                .andRespond(withSuccess(BODY, MediaType.APPLICATION_JSON));

        client.effectiveThreshold("USD", LocalDate.of(2026, 6, 1));

        server.verify();
    }

    @Test
    void khongCoNguongChoDongTienThiRong() {
        server.expect(requestTo(MASTER + "/internal/approval-thresholds"))
                .andRespond(withSuccess(BODY, MediaType.APPLICATION_JSON));

        Optional<BigDecimal> threshold = client.effectiveThreshold("VND", LocalDate.of(2026, 6, 1));

        server.verify();
        assertThat(threshold).isEmpty();
    }
}
