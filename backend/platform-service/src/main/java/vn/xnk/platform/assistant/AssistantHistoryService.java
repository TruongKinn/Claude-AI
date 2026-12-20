package vn.xnk.platform.assistant;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.platform.assistant.AssistantTypes.ChatAnswer;
import vn.xnk.platform.assistant.AssistantTypes.DraftOrder;

/**
 * Lưu và đọc lịch sử Trợ lý XNK theo từng người dùng. Mọi thao tác kiểm tra chủ sở hữu; cuộc của người khác
 * trả về NOT_FOUND để không lộ sự tồn tại.
 */
@Service
public class AssistantHistoryService {

    static final int TITLE_CHARS = 200;
    static final int MAX_PAGE_SIZE = 50;

    /** Tóm tắt một cuộc trò chuyện cho danh sách. */
    public record ConversationSummary(UUID id, String title, Instant updatedAt) {
    }

    /** Một tin nhắn đã lưu; {@code draft} chỉ có ở tin trợ lý soạn nháp. */
    public record StoredMessage(String role, String content, String provider, DraftOrder draft) {
    }

    /** Toàn bộ cuộc trò chuyện. */
    public record ConversationDetail(UUID id, String title, List<StoredMessage> messages) {
    }

    private final AssistantConversationRepository conversations;
    private final AssistantMessageRepository messages;
    private final ObjectMapper json;

    public AssistantHistoryService(AssistantConversationRepository conversations,
            AssistantMessageRepository messages, ObjectMapper json) {
        this.conversations = conversations;
        this.messages = messages;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<ConversationSummary> list(UUID owner, int page, int size) {
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        return conversations.findByOwnerUserIdOrderByUpdatedAtDescIdDesc(owner,
                        PageRequest.of(Math.max(page, 0), safeSize))
                .stream()
                .map(c -> new ConversationSummary(c.getId(), c.getTitle(), c.getUpdatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public ConversationDetail detail(UUID owner, UUID id) {
        AssistantConversation c = owned(owner, id);
        List<StoredMessage> items = messages.findByConversationIdOrderBySeqAsc(id).stream()
                .map(m -> new StoredMessage(m.getRole(), m.getContent(), m.getProvider(), draftOf(m.getDraftJson())))
                .toList();
        return new ConversationDetail(c.getId(), c.getTitle(), items);
    }

    /** Kiểm tra quyền trước khi gọi model; ném NOT_FOUND nếu không phải cuộc của người này. */
    @Transactional(readOnly = true)
    public void requireOwned(UUID owner, UUID id) {
        owned(owner, id);
    }

    /**
     * Lưu một lượt hỏi-đáp. {@code conversationId} null thì tạo cuộc mới, tiêu đề lấy từ câu hỏi đầu tiên.
     * Trả về id cuộc trò chuyện.
     */
    @Transactional
    public UUID appendTurn(UUID owner, UUID conversationId, String question, ChatAnswer answer) {
        Instant now = Instant.now();
        AssistantConversation c;
        int seq;
        if (conversationId == null) {
            c = new AssistantConversation(UUID.randomUUID(), owner, titleOf(question), now);
            conversations.save(c);
            seq = 0;
        } else {
            c = owned(owner, conversationId);
            c.touch(now);
            seq = messages.maxSeq(c.getId());
        }
        messages.save(new AssistantMessage(UUID.randomUUID(), c.getId(), seq + 1, "user", question, null, null, now));
        messages.save(new AssistantMessage(UUID.randomUUID(), c.getId(), seq + 2, "assistant", answer.reply(),
                answer.provider(), draftJson(answer.draft()), now));
        return c.getId();
    }

    @Transactional
    public void delete(UUID owner, UUID id) {
        conversations.delete(owned(owner, id));
    }

    private AssistantConversation owned(UUID owner, UUID id) {
        return conversations.findByIdAndOwnerUserId(id, owner)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy cuộc trò chuyện"));
    }

    static String titleOf(String question) {
        String t = question.strip().replaceAll("\\s+", " ");
        return t.length() <= TITLE_CHARS ? t : t.substring(0, TITLE_CHARS);
    }

    private String draftJson(DraftOrder draft) {
        if (draft == null) {
            return null;
        }
        try {
            return json.writeValueAsString(draft);
        } catch (JacksonException e) {
            return null; // nháp không ghi được thì tin vẫn lưu, chỉ mất thẻ nháp
        }
    }

    private DraftOrder draftOf(String raw) {
        if (raw == null) {
            return null;
        }
        try {
            return json.readValue(raw, DraftOrder.class);
        } catch (JacksonException e) {
            return null;
        }
    }
}
