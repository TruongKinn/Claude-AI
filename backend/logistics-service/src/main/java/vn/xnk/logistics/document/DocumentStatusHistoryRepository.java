package vn.xnk.logistics.document;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentStatusHistoryRepository extends JpaRepository<DocumentStatusHistory, UUID> {

    List<DocumentStatusHistory> findByDocumentIdOrderByAtAscIdAsc(UUID documentId);
}
