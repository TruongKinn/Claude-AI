package vn.xnk.finance.rate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Nguồn tự động (R13): tỷ giá từ open.er-api.com (không cần khóa API, cập nhật mỗi ngày một lần).
 * Nguồn trả theo USD: 1 USD bằng {@code rates.VND} VND, nên 1 đơn vị X bằng {@code rates.VND / rates.X} VND.
 * Điều khoản của nguồn yêu cầu ghi nguồn "Rates By Exchange Rate API" (https://www.exchangerate-api.com).
 * API chỉ trả tỷ giá mới nhất, nên ngày {@code date} là ngày chạy job; không lấy được tỷ giá lịch sử.
 */
@Component
public class OpenExchangeRateProvider implements ExchangeRateProvider {

    public static final String SOURCE = "OPEN_ER_API";
    static final String DEFAULT_FEED_URL = "https://open.er-api.com/v6/latest/USD";
    private static final String BASE_CURRENCY = "VND";
    private static final int SCALE = 6;

    private final RestClient restClient;
    private final String feedUrl;

    @Autowired
    public OpenExchangeRateProvider(RestClient.Builder builder,
            @Value("${xnk.finance.exchange-rate.feed-url:" + DEFAULT_FEED_URL + "}") String feedUrl) {
        this(builder.requestFactory(timeouts()).build(), feedUrl);
    }

    OpenExchangeRateProvider(RestClient restClient, String feedUrl) {
        this.restClient = restClient;
        this.feedUrl = feedUrl;
    }

    private static SimpleClientHttpRequestFactory timeouts() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));
        return factory;
    }

    @Override
    public String source() {
        return SOURCE;
    }

    @Override
    public boolean automatic() {
        return true;
    }

    @Override
    public List<RateQuote> fetch(LocalDate date) {
        FeedResponse body;
        try {
            body = restClient.get().uri(feedUrl).retrieve().body(FeedResponse.class);
        } catch (RestClientException ex) {
            throw new RateSourceException(SOURCE + " không truy cập được: " + ex.getMessage());
        }
        if (body == null || !"success".equals(body.result()) || body.rates() == null) {
            throw new RateSourceException(SOURCE + " trả dữ liệu không hợp lệ");
        }
        BigDecimal vndPerUsd = body.rates().get(BASE_CURRENCY);
        if (vndPerUsd == null || vndPerUsd.signum() <= 0) {
            throw new RateSourceException(SOURCE + " thiếu tỷ giá VND");
        }
        List<RateQuote> quotes = new ArrayList<>();
        for (Map.Entry<String, BigDecimal> entry : body.rates().entrySet()) {
            BigDecimal perUsd = entry.getValue();
            if (BASE_CURRENCY.equals(entry.getKey()) || perUsd == null || perUsd.signum() <= 0) {
                continue;
            }
            quotes.add(new RateQuote(entry.getKey(), vndPerUsd.divide(perUsd, SCALE, RoundingMode.HALF_UP)));
        }
        return quotes;
    }

    /** Phần dùng của phản hồi: {@code result} là "success" khi thành công, {@code rates} theo đơn vị USD. */
    record FeedResponse(String result, Map<String, BigDecimal> rates) {
    }
}
