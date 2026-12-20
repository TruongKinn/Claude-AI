package vn.xnk.platform.assistant;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Cấu hình trợ lý AI (xnk.assistant.*).
 *
 * @param apiKey           khóa Claude API, chỉ lấy từ biến môi trường ANTHROPIC_API_KEY; rỗng thì API trả 503
 * @param model            mã model Claude
 * @param baseUrl          gốc URL Claude API
 * @param maxToolRounds    số vòng gọi công cụ tối đa cho mỗi câu hỏi
 * @param maxResultChars   số ký tự tối đa của một kết quả công cụ trả cho model (quá thì cắt)
 * @param maxMessages      số tin tối đa trong một yêu cầu
 * @param maxMessageChars  số ký tự tối đa của một tin
 * @param tradeBaseUrl     gốc URL trade-service
 * @param financeBaseUrl   gốc URL finance-service
 * @param logisticsBaseUrl gốc URL logistics-service
 * @param timeout          thời gian chờ mỗi lần gọi ra ngoài (Claude API và các service)
 */
@ConfigurationProperties("xnk.assistant")
public record AssistantProperties(
        String apiKey,
        @DefaultValue("claude-sonnet-5-5") String model,
        @DefaultValue("https://api.anthropic.com") String baseUrl,
        @DefaultValue("5") int maxToolRounds,
        @DefaultValue("8000") int maxResultChars,
        @DefaultValue("20") int maxMessages,
        @DefaultValue("4000") int maxMessageChars,
        @DefaultValue("http://localhost:8082") String tradeBaseUrl,
        @DefaultValue("http://localhost:8084") String financeBaseUrl,
        @DefaultValue("http://localhost:8083") String logisticsBaseUrl,
        @DefaultValue("60s") Duration timeout) {

    /** Che apiKey để không lọt vào log hay thông báo lỗi. */
    @Override
    public String toString() {
        return "AssistantProperties[apiKey=***, model=" + model + ", baseUrl=" + baseUrl + ", maxToolRounds="
                + maxToolRounds + ", maxResultChars=" + maxResultChars + ", maxMessages=" + maxMessages
                + ", maxMessageChars=" + maxMessageChars + ", tradeBaseUrl=" + tradeBaseUrl + ", financeBaseUrl="
                + financeBaseUrl + ", logisticsBaseUrl=" + logisticsBaseUrl + ", timeout=" + timeout + "]";
    }
}
