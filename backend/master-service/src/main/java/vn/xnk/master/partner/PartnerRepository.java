package vn.xnk.master.partner;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Đối tác đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404 (FR-004, FR-025). */
public interface PartnerRepository extends JpaRepository<Partner, UUID>, ScopedRepository<Partner, UUID> {

    boolean existsByCode(String code);
}
