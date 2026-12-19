package vn.xnk.finance.rate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class OpenExchangeRateProviderTest {

    private static final String URL = "https://open.er-api.com/v6/latest/USD";

    private static final String BODY = """
            {"result":"success","base_code":"USD","rates":{"USD":1,"VND":26000,"EUR":0.5,"JPY":160,"XYZ":0}}
            """;

    @Test
    void convertsUsdBasedRatesToVndPerUnit() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL))
                .andRespond(withSuccess(BODY, MediaType.APPLICATION_JSON));

        List<RateQuote> quotes = new OpenExchangeRateProvider(builder.build(), URL).fetch(LocalDate.of(2026, 12, 19));

        assertThat(quotes).extracting(RateQuote::currency).containsExactlyInAnyOrder("USD", "EUR", "JPY");
        assertThat(rate(quotes, "USD")).isEqualByComparingTo("26000");
        assertThat(rate(quotes, "EUR")).isEqualByComparingTo("52000");
        assertThat(rate(quotes, "JPY")).isEqualByComparingTo(new BigDecimal("162.5"));
        server.verify();
    }

    @Test
    void serverErrorBecomesRateSourceException() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL)).andRespond(withServerError());

        assertThatThrownBy(() -> new OpenExchangeRateProvider(builder.build(), URL).fetch(LocalDate.now()))
                .isInstanceOf(RateSourceException.class);
    }

    @Test
    void failedResultBecomesRateSourceException() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo(URL))
                .andRespond(withSuccess("{\"result\":\"error\"}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> new OpenExchangeRateProvider(builder.build(), URL).fetch(LocalDate.now()))
                .isInstanceOf(RateSourceException.class);
    }

    private static BigDecimal rate(List<RateQuote> quotes, String currency) {
        return quotes.stream().filter(q -> q.currency().equals(currency)).findFirst().orElseThrow().rateToBase();
    }
}
