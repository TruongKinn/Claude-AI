package vn.xnk.platform.assistant;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.Realm;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.AssistantTypes.ChatAnswer;
import vn.xnk.platform.assistant.AssistantTypes.ChatMessage;

/** {@code POST /api/platform/v1/assistant/chat} (openapi operationId {@code assistantChat}); chỉ nhân viên nội bộ. */
@RestController
@RequestMapping("/api/platform/v1/assistant")
public class AssistantController {

    private static final String BEARER_PREFIX = "Bearer ";

    private final AssistantService service;
    private final AccessContextResolver resolver;

    public AssistantController(AssistantService service, AccessContextResolver resolver) {
        this.service = service;
        this.resolver = resolver;
    }

    /** Yêu cầu: lịch sử hội thoại, tin cuối là của người dùng. */
    public record ChatRequest(List<ChatMessage> messages) {
    }

    @PostMapping("/chat")
    @RequiresPermission("report:view")
    @Operation(operationId = "assistantChat")
    public ChatAnswer chat(@RequestBody ChatRequest request, HttpServletRequest http) {
        AccessContext ctx = resolver.current();
        if (ctx.realm() != Realm.INTERNAL) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Trợ lý chỉ dành cho nhân viên nội bộ");
        }
        String header = http.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED, "Thiếu mã truy cập");
        }
        return service.chat(ctx, header.substring(BEARER_PREFIX.length()), request.messages());
    }
}
