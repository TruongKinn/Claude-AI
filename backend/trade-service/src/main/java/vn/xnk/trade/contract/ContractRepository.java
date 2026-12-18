package vn.xnk.trade.contract;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Hợp đồng đi qua {@link ScopedRepository}: id ngoài phạm vi trả rỗng, lớp web đổi thành 404 (FR-004). */
public interface ContractRepository extends JpaRepository<Contract, UUID>, ScopedRepository<Contract, UUID> {
}
