package vn.xnk.platform.report;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/** Job báo cáo. Mọi truy vấn lọc theo người yêu cầu: người dùng không thấy job của người khác. */
public interface ReportJobRepository extends JpaRepository<ReportJob, UUID> {

    Optional<ReportJob> findByIdAndRequestedBy(UUID id, UUID requestedBy);

    long countByRequestedByAndStatusIn(UUID requestedBy, Collection<ReportJob.Status> statuses);

    List<ReportJob> findByRequestedByOrderByCreatedAtDescIdDesc(UUID requestedBy, Pageable page);
}
