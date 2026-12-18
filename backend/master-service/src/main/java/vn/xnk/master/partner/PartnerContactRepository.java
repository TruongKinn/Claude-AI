package vn.xnk.master.partner;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PartnerContactRepository extends JpaRepository<PartnerContact, UUID> {

    List<PartnerContact> findByPartnerIdOrderByNameAsc(UUID partnerId);
}
