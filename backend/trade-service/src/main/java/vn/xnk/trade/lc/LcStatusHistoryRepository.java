package vn.xnk.trade.lc;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** Lịch sử trạng thái L/C; phạm vi được kiểm ở L/C trước khi đọc. */
public interface LcStatusHistoryRepository extends JpaRepository<LcStatusHistory, UUID> {

    List<LcStatusHistory> findByLcIdOrderByAtAscIdAsc(UUID lcId);
}
