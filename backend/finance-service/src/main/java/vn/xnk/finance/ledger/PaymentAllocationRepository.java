package vn.xnk.finance.ledger;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentAllocationRepository extends JpaRepository<PaymentAllocation, UUID> {

    List<PaymentAllocation> findAllByPaymentId(UUID paymentId);

    List<PaymentAllocation> findAllByAccountItemId(UUID accountItemId);
}
