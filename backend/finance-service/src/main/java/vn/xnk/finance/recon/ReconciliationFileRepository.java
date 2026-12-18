package vn.xnk.finance.recon;

import java.util.UUID;
import vn.xnk.common.security.ScopedRepository;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReconciliationFileRepository extends JpaRepository<ReconciliationFile, UUID>,
        ScopedRepository<ReconciliationFile, UUID> {
}
