package vn.xnk.finance.ledger;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

public interface PaymentRepository extends JpaRepository<Payment, UUID>, ScopedRepository<Payment, UUID> {
}
