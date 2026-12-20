package vn.xnk.platform.assistant;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.Realm;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.AssistantHistoryService.ConversationDetail;
import vn.xnk.platform.assistant.AssistantHistoryService.ConversationSummary;
import vn.xnk.platform.assistant.AssistantTypes.ChatAnswer;
import vn.xnk.platform.assistant.AssistantTypes.ChatMessage;
import vn.xnk.platform.assistant.AssistantTypes.ProvidersResponse;

/** {@code POST /api/platform/v1/assistant/chat} (operationId {@code assistantChat}) và {@code GET /assistant/providers} ({@code assistantProviders}); chỉ nhân viên nội bộ. */
@RestController
@RequestMapping("/api/platform/v1/assistant")
public class AssistantController {

    private static final String BEARER_PREFIX = "Bearer ";

    private final AssistantService service;
    private final ModelClientRegistry models;
    private final AccessContextResolver resolver;
    private final AssistantHistoryService history;

    public AssistantController(AssistantService service, ModelClientRegistry models,
            AccessContextResolver resolver, AssistantHistoryService history) {
        this.service = service;
        this.models = models;
        this.resolver = resolver;
        this.history = history;
    }

    /**
     * Yêu cầu: lịch sử hội thoại (tin cuối là của người dùng), mã nhà cung cấp tùy chọn (rỗng = mặc định) và
     * {@code conversationId} tùy chọn để lưu lượt này vào cuộc trò chuyện có sẵn (null = tạo cuộc mới).
     */
    public record ChatRequest(List<ChatMessage> messages, String provider, UUID conversationId) {

        public ChatRequest(List<ChatMessage> messages, String provider) {
            this(messages, provider, null);
        }
    }

    /** Danh sách nhà cung cấp model và mã mặc định cho ô chọn trên giao diện; không trả khóa API. */
    @GetMapping("/providers")
    @RequiresPermission("report:view")
    @Operation(operationId = "assistantProviders")
    public ProvidersResponse providers() {
        requireInternal();
        return new ProvidersResponse(models.providers(), models.defaultProviderId());
    }

    @PostMapping("/chat")
    @RequiresPermission("report:view")
    @Operation(operationId = "assistantChat")
    public ChatAnswer chat(@RequestBody ChatRequest request, HttpServletRequest http) {
        AccessContext ctx = requireInternal();
        String header = http.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED, "Thiếu mã truy cập");
        }
        // Kiểm tra quyền sở hữu trước khi gọi model; chỉ lưu khi trả lời thành công.
        if (request.conversationId() != null) {
            history.requireOwned(ctx.userId(), request.conversationId());
        }
        ChatAnswer answer = service.chat(ctx, header.substring(BEARER_PREFIX.length()), request.messages(),
                request.provider());
        String question = request.messages().get(request.messages().size() - 1).content();
        UUID savedId = history.appendTurn(ctx.userId(), request.conversationId(), question, answer);
        return answer.withConversationId(savedId);
    }

    /** Danh sách cuộc trò chuyện của chính người dùng, mới nhất trước, phân trang. */
    @GetMapping("/conversations")
    @RequiresPermission("report:view")
    @Operation(operationId = "assistantConversations")
    public List<ConversationSummary> conversations(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        AccessContext ctx = requireInternal();
        return history.list(ctx.userId(), page, size);
    }

    @GetMapping("/conversations/{id}")
    @RequiresPermission("report:view")
    @Operation(operationId = "assistantConversation")
    public ConversationDetail conversation(@PathVariable UUID id) {
        AccessContext ctx = requireInternal();
        return history.detail(ctx.userId(), id);
    }

    @DeleteMapping("/conversations/{id}")
    @RequiresPermission("report:view")
    @Operation(operationId = "assistantDeleteConversation")
    public ResponseEntity<Void> deleteConversation(@PathVariable UUID id) {
        AccessContext ctx = requireInternal();
        history.delete(ctx.userId(), id);
        return ResponseEntity.noContent().build();
    }

    private AccessContext requireInternal() {
        AccessContext ctx = resolver.current();
        if (ctx.realm() != Realm.INTERNAL) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Trợ lý chỉ dành cho nhân viên nội bộ");
        }
        return ctx;
    }
}
