package vn.xnk.platform.assistant;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Cuộc trò chuyện; mọi truy vấn lọc theo chủ sở hữu. */
public interface AssistantConversationRepository extends JpaRepository<AssistantConversation, UUID> {

    Optional<AssistantConversation> findByIdAndOwnerUserId(UUID id, UUID ownerUserId);

    List<AssistantConversation> findByOwnerUserIdOrderByUpdatedAtDescIdDesc(UUID ownerUserId, Pageable page);
}

/** Tin nhắn; chỉ đọc qua cuộc trò chuyện đã kiểm tra quyền. */
interface AssistantMessageRepository extends JpaRepository<AssistantMessage, UUID> {

    List<AssistantMessage> findByConversationIdOrderBySeqAsc(UUID conversationId);

    @Query("SELECT COALESCE(MAX(m.seq), 0) FROM AssistantMessage m WHERE m.conversationId = :conversationId")
    int maxSeq(@Param("conversationId") UUID conversationId);
}
