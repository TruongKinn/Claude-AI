package vn.xnk.platform.notification;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Thông báo của một người dùng. Mọi truy vấn lọc theo {@code userId} của người gọi (không có phạm vi nghiệp vụ). */
public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    Optional<Notification> findByIdAndUserId(UUID id, UUID userId);

    long countByUserIdAndReadAtIsNull(UUID userId);

    boolean existsByUserIdAndEventId(UUID userId, UUID eventId);

    /** Trang đầu, mới nhất trước. */
    @Query("""
            SELECT n FROM Notification n
            WHERE n.userId = :userId AND (:unreadOnly = false OR n.readAt IS NULL)
            ORDER BY n.createdAt DESC, n.id DESC
            """)
    List<Notification> firstPage(@Param("userId") UUID userId, @Param("unreadOnly") boolean unreadOnly,
            Pageable page);

    /** Trang tiếp theo, đứng sau con trỏ (createdAt, id). */
    @Query("""
            SELECT n FROM Notification n
            WHERE n.userId = :userId AND (:unreadOnly = false OR n.readAt IS NULL)
              AND (n.createdAt < :before OR (n.createdAt = :before AND n.id < :beforeId))
            ORDER BY n.createdAt DESC, n.id DESC
            """)
    List<Notification> pageAfter(@Param("userId") UUID userId, @Param("unreadOnly") boolean unreadOnly,
            @Param("before") Instant before, @Param("beforeId") UUID beforeId, Pageable page);

    @Modifying
    @Query("UPDATE Notification n SET n.readAt = :at WHERE n.userId = :userId AND n.readAt IS NULL")
    int markAllRead(@Param("userId") UUID userId, @Param("at") Instant at);
}
