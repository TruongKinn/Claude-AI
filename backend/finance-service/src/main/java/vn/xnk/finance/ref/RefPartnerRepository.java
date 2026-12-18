package vn.xnk.finance.ref;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefPartnerRepository extends JpaRepository<RefPartner, UUID> {
}
