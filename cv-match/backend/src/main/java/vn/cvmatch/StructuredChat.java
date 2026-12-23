package vn.cvmatch;

import com.anthropic.errors.AnthropicException;
import com.anthropic.errors.AnthropicServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.util.function.Predicate;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.converter.BeanOutputConverter;

/** Một lời gọi AI trả về object Java: thử lại một lần khi sai cấu trúc, không thử lại khi nhà cung cấp lỗi. */
final class StructuredChat {
    private static final Logger log = LoggerFactory.getLogger(StructuredChat.class);
    private final ChatClient client;
    private final boolean configured;

    StructuredChat(ChatModel model, String apiKey) {
        this.client = ChatClient.create(model);
        this.configured = apiKey != null && !apiKey.isBlank();
    }

    <T> CvAi.AiResult<T> ask(String system, String user, Class<T> type, Predicate<T> valid) {
        if (!configured) {
            throw new ApiException(503, "AI_UNAVAILABLE", "Chưa cấu hình ANTHROPIC_API_KEY.");
        }
        var converter = new BeanOutputConverter<>(type);
        var instructions = system + "\n" + converter.getFormat();
        long input = 0;
        long output = 0;
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                var response = client.prompt().system(s -> s.text("{text}").param("text", instructions))
                        .user(u -> u.text("{text}").param("text", user)).call().chatResponse();
                var usage = response.getMetadata().getUsage();
                input += usage.getPromptTokens();
                output += usage.getCompletionTokens();
                if ("max_tokens".equalsIgnoreCase(response.getResult().getMetadata().getFinishReason())) {
                    throw new ApiException(502, "AI_TOO_LONG", "Câu trả lời của AI bị cắt vì quá dài. Hãy rút gọn tin hoặc CV.");
                }
                var value = converter.convert(response.getResult().getOutput().getText());
                if (value != null && valid.test(value)) {
                    return new CvAi.AiResult<>(value, input, output);
                }
            } catch (ApiException e) {
                throw e;
            } catch (AnthropicException e) {
                throw providerError(e);
            } catch (RuntimeException e) {
                // Trả lời sai cấu trúc: thử lại. Chỉ ghi tên lỗi, không ghi nội dung.
                log.warn("ai reply rejected error={}", e.getClass().getSimpleName());
            }
        }
        throw new ApiException(502, "AI_INVALID", "AI trả về kết quả không đúng định dạng.");
    }

    private static ApiException providerError(AnthropicException e) {
        int status = e instanceof AnthropicServiceException service ? service.statusCode() : 0;
        log.warn("ai call failed error={} status={}", e.getClass().getSimpleName(), status);
        var message = status == 401 || status == 403 || status == 404
                ? "Nhà cung cấp AI từ chối: kiểm tra ANTHROPIC_API_KEY và CVMATCH_MODEL."
                : "Không gọi được nhà cung cấp AI, hãy thử lại sau.";
        return new ApiException(503, "AI_UNAVAILABLE", message);
    }

    /** Bọc dữ liệu người dùng trong thẻ; dữ liệu không tự đóng thẻ được. */
    static String tagged(String tag, String content) {
        return "<" + tag + ">\n" + content.replaceAll("(?i)</\\s*" + tag + "\\s*>", "") + "\n</" + tag + ">";
    }
}
