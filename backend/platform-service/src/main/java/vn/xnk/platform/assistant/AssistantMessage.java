package vn.xnk.platform.assistant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Một tin nhắn trong cuộc trò chuyện; {@code draftJson} là nháp đơn hàng (JSON) nếu có. */
@Entity
@Table(name = "assistant_message", schema = "platform")
public class AssistantMessage {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "conversation_id", nullable = false, updatable = false)
    private UUID conversationId;

    @Column(name = "seq", nullable = false, updatable = false)
    private int seq;

    @Column(name = "role", nullable = false, length = 16, updatable = false)
    private String role;

    @Column(name = "content", nullable = false, updatable = false)
    private String content;

    @Column(name = "provider", length = 32, updatable = false)
    private String provider;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "draft", columnDefinition = "jsonb", updatable = false)
    private String draftJson;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected AssistantMessage() {
        // Dành cho JPA.
    }

    public AssistantMessage(UUID id, UUID conversationId, int seq, String role, String content, String provider,
            String draftJson, Instant now) {
        this.id = id;
        this.conversationId = conversationId;
        this.seq = seq;
        this.role = role;
        this.content = content;
        this.provider = provider;
        this.draftJson = draftJson;
        this.createdAt = now;
    }

    public int getSeq() { return seq; }
    public String getRole() { return role; }
    public String getContent() { return content; }
    public String getProvider() { return provider; }
    public String getDraftJson() { return draftJson; }
}
