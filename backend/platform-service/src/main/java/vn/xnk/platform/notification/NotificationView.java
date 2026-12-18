package vn.xnk.platform.notification;

import java.time.Instant;
import java.util.UUID;

/** Hình dạng thông báo trong REST và WebSocket (events.md mục 7, openapi Notification). */
public record NotificationView(
        UUID id,
        String type,
        String title,
        String body,
        String link,
        Instant createdAt,
        Instant readAt) {

    public static NotificationView from(Notification n) {
        return new NotificationView(n.getId(), n.getType(), n.getTitle(), n.getBody(), n.getLink(),
                n.getCreatedAt(), n.getReadAt());
    }
}
