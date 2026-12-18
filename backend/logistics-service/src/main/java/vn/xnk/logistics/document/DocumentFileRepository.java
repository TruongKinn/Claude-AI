package vn.xnk.logistics.document;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.logistics.scan.ScanStatus;

public interface DocumentFileRepository extends JpaRepository<DocumentFile, UUID> {

    List<DocumentFile> findByDocumentIdOrderByVersionAscUploadedAtAsc(UUID documentId);

    List<DocumentFile> findByDocumentIdAndVersion(UUID documentId, int version);

    Optional<DocumentFile> findByIdAndDocumentId(UUID id, UUID documentId);

    List<DocumentFile> findTop20ByScanStatusOrderByUploadedAtAsc(ScanStatus scanStatus);
}
