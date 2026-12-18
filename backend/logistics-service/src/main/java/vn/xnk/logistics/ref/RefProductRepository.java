package vn.xnk.logistics.ref;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefProductRepository extends JpaRepository<RefProduct, UUID> {
}
