package vn.xnk.platform.assistant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Một cuộc trò chuyện của Trợ lý XNK, thuộc về một người dùng nội bộ (V1005). */
@Entity
@Table(name = "assistant_conversation", schema = "platform")
public class AssistantConversation {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "owner_user_id", nullable = false, updatable = false)
    private UUID ownerUserId;

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AssistantConversation() {
        // Dành cho JPA.
    }

    public AssistantConversation(UUID id, UUID ownerUserId, String title, Instant now) {
        this.id = id;
        this.ownerUserId = ownerUserId;
        this.title = title;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void touch(Instant now) {
        this.updatedAt = now;
    }

    public UUID getId() { return id; }
    public UUID getOwnerUserId() { return ownerUserId; }
    public String getTitle() { return title; }
    public Instant getUpdatedAt() { return updatedAt; }
}
