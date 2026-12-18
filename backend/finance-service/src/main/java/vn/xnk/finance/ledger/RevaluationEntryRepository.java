package vn.xnk.finance.ledger;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

public interface RevaluationEntryRepository extends JpaRepository<RevaluationEntry, UUID>,
        ScopedRepository<RevaluationEntry, UUID> {

    boolean existsByRunDateAndAccountItemId(LocalDate runDate, UUID accountItemId);
}
