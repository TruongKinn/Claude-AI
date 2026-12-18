package vn.xnk.platform.notification;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

/** Tùy chọn nhận thông báo theo loại sự kiện của một người dùng (data-model.md mục 5). Mặc định bật cả hai kênh. */
@Entity
@Table(name = "notification_preference")
public class NotificationPreference {

    @Id
    @Column(name = "id", nullable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "type", nullable = false, length = 64)
    private String type;

    @Column(name = "in_app", nullable = false)
    private boolean inApp;

    @Column(name = "email", nullable = false)
    private boolean email;

    protected NotificationPreference() {
        // Dành cho JPA.
    }

    public NotificationPreference(UUID id, UUID userId, String type, boolean inApp, boolean email) {
        this.id = id;
        this.userId = userId;
        this.type = type;
        this.inApp = inApp;
        this.email = email;
    }

    public void update(boolean inApp, boolean email) {
        this.inApp = inApp;
        this.email = email;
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

    public boolean isInApp() {
        return inApp;
    }

    public boolean isEmail() {
        return email;
    }
}
