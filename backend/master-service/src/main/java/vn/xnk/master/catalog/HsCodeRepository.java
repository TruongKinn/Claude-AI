package vn.xnk.master.catalog;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface HsCodeRepository extends JpaRepository<HsCode, UUID>, JpaSpecificationExecutor<HsCode> {

    boolean existsByCode(String code);
}
