package vn.xnk.platform.notification;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Một thông báo trong ứng dụng của một người dùng (data-model.md mục 5). Duy nhất {@code (userId, eventId)}:
 * sự kiện giao lặp không tạo thông báo thứ hai (FR-027).
 */
@Entity
@Table(name = "notification")
public class Notification {

    /** Trạng thái gửi email; {@code NONE} khi chưa có tác vụ gửi. */
    public enum EmailStatus {
        NONE, SENT, FAILED, SKIPPED
    }

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "type", nullable = false, length = 64, updatable = false)
    private String type;

    @Column(name = "title", nullable = false, length = 255, updatable = false)
    private String title;

    @Column(name = "body", length = 2000, updatable = false)
    private String body;

    @Column(name = "link", length = 512, updatable = false)
    private String link;

    @Column(name = "event_id", nullable = false, updatable = false)
    private UUID eventId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "email_status", nullable = false, length = 16)
    private EmailStatus emailStatus;

    protected Notification() {
        // Dành cho JPA.
    }

    public Notification(UUID id, UUID userId, String type, String title, String body, String link, UUID eventId,
            Instant createdAt) {
        this.id = id;
        this.userId = userId;
        this.type = type;
        this.title = title;
        this.body = body;
        this.link = link;
        this.eventId = eventId;
        this.createdAt = createdAt;
        this.emailStatus = EmailStatus.NONE;
    }

    /** Đánh dấu đã đọc một lần; lần sau giữ nguyên thời điểm đọc đầu tiên. */
    public void markRead(Instant at) {
        if (readAt == null) {
            readAt = at;
        }
    }

    public void recordEmail(EmailStatus status) {
        this.emailStatus = status;
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getType() {
        return type;
    }

    public String getTitle() {
        return title;
    }

    public String getBody() {
        return body;
    }

    public String getLink() {
        return link;
    }

    public UUID getEventId() {
        return eventId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getReadAt() {
        return readAt;
    }

    public EmailStatus getEmailStatus() {
        return emailStatus;
    }
}
