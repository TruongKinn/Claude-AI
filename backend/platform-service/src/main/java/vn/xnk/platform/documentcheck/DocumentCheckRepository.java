package vn.xnk.platform.documentcheck;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.platform.documentcheck.CheckTypes.Kind;

/** Lịch sử đối chiếu. Người gọi phải kiểm quyền xem chứng từ qua logistics-service trước khi trả dữ liệu ra ngoài. */
interface DocumentCheckRepository extends JpaRepository<DocumentCheckRecord, UUID> {

    List<DocumentCheckRecord> findTop20ByDocumentIdOrderByCreatedAtDescIdDesc(UUID documentId);

    List<DocumentCheckRecord> findTop50ByOrderIdAndDocumentTypeOrderByCreatedAtDescIdDesc(UUID orderId,
            Kind documentType);
}
