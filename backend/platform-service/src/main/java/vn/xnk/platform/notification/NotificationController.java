package vn.xnk.platform.notification;

import io.swagger.v3.oas.annotations.Operation;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorCodec;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;

/**
 * Thông báo của chính người gọi và tùy chọn nhận thông báo (contracts/openapi/platform-service.yaml, nhóm notifications).
 * Không có permission nghiệp vụ: mọi người đã đăng nhập đều xem thông báo của mình.
 */
@RestController
@RequestMapping("/api/platform/v1")
public class NotificationController {

    private static final int NOTIFICATION_PAGE_LIMIT_DEFAULT = 50;

    private final NotificationRepository notifications;
    private final NotificationPreferenceRepository preferences;
    private final AccessContextResolver resolver;

    public NotificationController(NotificationRepository notifications, NotificationPreferenceRepository preferences,
            AccessContextResolver resolver) {
        this.notifications = notifications;
        this.preferences = preferences;
        this.resolver = resolver;
    }

    /** Trang thông báo, mới nhất trước, kèm số chưa đọc để giao diện không cần gọi thêm. */
    @GetMapping("/notifications")
    @Operation(operationId = "listNotifications")
    @Transactional(readOnly = true)
    public NotificationPage listNotifications(
            @RequestParam(name = "limit", required = false) Integer limit,
            @RequestParam(name = "cursor", required = false) String cursor,
            @RequestParam(name = "unread", required = false, defaultValue = "false") boolean unread) {
        UUID userId = resolver.current().userId();
        int size = limit == null ? NOTIFICATION_PAGE_LIMIT_DEFAULT : CursorPage.normalizeLimit(limit);
        PageRequest page = PageRequest.of(0, size + 1);

        List<Notification> fetched;
        if (cursor == null) {
            fetched = notifications.firstPage(userId, unread, page);
        } else {
            CursorCodec.Position position = CursorCodec.decode(cursor);
            fetched = notifications.pageAfter(userId, unread, parseInstant(position.sortValue()), position.id(),
                    page);
        }
        CursorPage<Notification> result = CursorPage.of(fetched, size,
                n -> CursorCodec.encode(n.getCreatedAt().toString(), n.getId()));
        return new NotificationPage(result.items().stream().map(NotificationView::from).toList(),
                result.nextCursor(), notifications.countByUserIdAndReadAtIsNull(userId));
    }

    @PostMapping("/notifications/{id}/read")
    @Operation(operationId = "markNotificationRead")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void markNotificationRead(@PathVariable("id") UUID id) {
        UUID userId = resolver.current().userId();
        Notification notification = notifications.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy thông báo"));
        notification.markRead(Instant.now());
    }

    @PostMapping("/notifications/read-all")
    @Operation(operationId = "markAllNotificationsRead")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void markAllNotificationsRead() {
        notifications.markAllRead(resolver.current().userId(), Instant.now());
    }

    @GetMapping("/notification-preferences")
    @Operation(operationId = "getNotificationPreferences")
    @Transactional(readOnly = true)
    public List<PreferenceView> getNotificationPreferences() {
        return preferences.findByUserId(resolver.current().userId()).stream()
                .map(p -> new PreferenceView(p.getType(), p.isInApp(), p.isEmail()))
                .toList();
    }

    @PutMapping("/notification-preferences")
    @Operation(operationId = "setNotificationPreferences")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void setNotificationPreferences(@RequestBody List<PreferenceView> body) {
        UUID userId = resolver.current().userId();
        for (PreferenceView view : body) {
            NotificationPreference existing = preferences.findByUserIdAndType(userId, view.type());
            if (existing == null) {
                preferences.save(new NotificationPreference(UUID.randomUUID(), userId, view.type(),
                        view.inApp(), view.email()));
            } else {
                existing.update(view.inApp(), view.email());
            }
        }
    }

    private static Instant parseInstant(String value) {
        try {
            return Instant.parse(value);
        } catch (java.time.format.DateTimeParseException ex) {
            throw new ApiException(ErrorCode.BAD_REQUEST, "Con trỏ phân trang không hợp lệ");
        }
    }

    /** Trang thông báo: {@code items}, {@code nextCursor}, {@code unreadCount}. */
    public record NotificationPage(List<NotificationView> items, String nextCursor, long unreadCount) {
    }

    /** Tùy chọn một loại sự kiện (openapi NotificationPreference). */
    public record PreferenceView(String type, boolean inApp, boolean email) {
    }
}
