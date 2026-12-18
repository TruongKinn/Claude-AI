package vn.xnk.master.identity;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserLimitRepository extends JpaRepository<UserLimit, UUID> {

    List<UserLimit> findByUser(UserAccount user);
}
