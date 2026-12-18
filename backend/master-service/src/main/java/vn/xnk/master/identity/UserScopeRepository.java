package vn.xnk.master.identity;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserScopeRepository extends JpaRepository<UserScope, UUID> {

    List<UserScope> findByUser(UserAccount user);
}
