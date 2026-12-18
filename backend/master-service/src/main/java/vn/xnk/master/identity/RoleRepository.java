package vn.xnk.master.identity;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoleRepository extends JpaRepository<Role, UUID> {

    List<Role> findAllByCodeIn(Collection<String> codes);

    List<Role> findAllByOrderByCodeAsc();
}
