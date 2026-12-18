package vn.xnk.trade.contract;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ContractApprovalRepository extends JpaRepository<ContractApproval, UUID> {

    Optional<ContractApproval> findTopByContractIdOrderBySubmissionNoDesc(UUID contractId);

    long countByContractId(UUID contractId);
}
