package vn.cvmatch;

import com.anthropic.errors.AnthropicException;
import java.util.function.Predicate;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.converter.BeanOutputConverter;

/** Một lời gọi AI trả về object Java: thử lại một lần khi sai cấu trúc, không thử lại khi nhà cung cấp lỗi. */
final class StructuredChat {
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
                var value = converter.convert(response.getResult().getOutput().getText());
                if (value != null && valid.test(value)) {
                    return new CvAi.AiResult<>(value, input, output);
                }
            } catch (AnthropicException e) {
                throw new ApiException(503, "AI_UNAVAILABLE", "Không gọi được nhà cung cấp AI, hãy thử lại sau.");
            } catch (RuntimeException e) {
                // Trả lời sai cấu trúc: thử lại.
            }
        }
        throw new ApiException(502, "AI_INVALID", "AI trả về kết quả không đúng định dạng.");
    }

    /** Bọc dữ liệu người dùng trong thẻ; dữ liệu không tự đóng thẻ được. */
    static String tagged(String tag, String content) {
        return "<" + tag + ">\n" + content.replaceAll("(?i)</\\s*" + tag + "\\s*>", "") + "\n</" + tag + ">";
    }
}
