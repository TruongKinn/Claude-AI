package vn.xnk.trade.ref;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** Bản sao tham chiếu; không đi qua phạm vi vì đây là danh mục dùng chung của trade. */
public interface RefPartnerRepository extends JpaRepository<RefPartner, UUID> {
}
