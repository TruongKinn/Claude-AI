package vn.xnk.platform.audit;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Truy cập {@code platform.audit_log}. Mọi truy vấn đi qua AccessContext (R8, ScopedRepository). */
public interface AuditLogRepository extends JpaRepository<AuditLogEntry, UUID>, ScopedRepository<AuditLogEntry, UUID> {
}
