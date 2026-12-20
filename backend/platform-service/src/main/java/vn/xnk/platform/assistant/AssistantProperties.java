package vn.xnk.platform.assistant;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;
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
 * @param geminiApiKey     khóa Gemini API, chỉ lấy từ biến môi trường GEMINI_API_KEY; rỗng thì Gemini không khả dụng
 * @param geminiModel      mã model Gemini
 * @param geminiBaseUrl    gốc URL Gemini API
 * @param defaultProvider  mã nhà cung cấp mặc định (rỗng = tự chọn nhà cung cấp khả dụng đầu tiên)
 * @param masterBaseUrl    gốc URL master-service (tra cứu sản phẩm, chỉ đọc)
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
        @DefaultValue("60s") Duration timeout,
        String geminiApiKey,
        @DefaultValue("gemini-3.6-flash") String geminiModel,
        @DefaultValue("https://generativelanguage.googleapis.com") String geminiBaseUrl,
        String defaultProvider,
        @DefaultValue("http://localhost:8081") String masterBaseUrl) {

    /** Hàm dựng chính cho Spring Boot bind (hai hàm dựng nên cần chỉ định rõ). */
    @ConstructorBinding
    public AssistantProperties {
    }

    /** Dựng không cần masterBaseUrl (dùng mặc định); Spring Boot bind bằng hàm dựng chính. */
    public AssistantProperties(String apiKey, String model, String baseUrl, int maxToolRounds, int maxResultChars,
            int maxMessages, int maxMessageChars, String tradeBaseUrl, String financeBaseUrl, String logisticsBaseUrl,
            Duration timeout, String geminiApiKey, String geminiModel, String geminiBaseUrl, String defaultProvider) {
        this(apiKey, model, baseUrl, maxToolRounds, maxResultChars, maxMessages, maxMessageChars, tradeBaseUrl,
                financeBaseUrl, logisticsBaseUrl, timeout, geminiApiKey, geminiModel, geminiBaseUrl, defaultProvider,
                "http://localhost:8081");
    }

    /** Che cả hai khóa API để không lọt vào log hay thông báo lỗi. */
    @Override
    public String toString() {
        return "AssistantProperties[apiKey=***, geminiApiKey=***, geminiModel=" + geminiModel + ", geminiBaseUrl="
                + geminiBaseUrl + ", defaultProvider=" + defaultProvider + ", model=" + model + ", baseUrl=" + baseUrl + ", maxToolRounds="
                + maxToolRounds + ", maxResultChars=" + maxResultChars + ", maxMessages=" + maxMessages
                + ", maxMessageChars=" + maxMessageChars + ", tradeBaseUrl=" + tradeBaseUrl + ", financeBaseUrl="
                + financeBaseUrl + ", logisticsBaseUrl=" + logisticsBaseUrl + ", timeout=" + timeout + "]";
    }
}
