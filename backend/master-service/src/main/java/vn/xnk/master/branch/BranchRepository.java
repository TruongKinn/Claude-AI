package vn.xnk.master.branch;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Chi nhánh đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404 (FR-017). */
public interface BranchRepository extends JpaRepository<Branch, UUID>, ScopedRepository<Branch, UUID> {

    boolean existsByCode(String code);
}
