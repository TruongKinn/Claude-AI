package vn.xnk.logistics.document;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Chứng từ đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404 (FR-004, FR-025). */
public interface DocumentRepository extends JpaRepository<Document, UUID>, ScopedRepository<Document, UUID> {

    List<Document> findByOrderIdAndSource(UUID orderId, DocumentSource source);
}
