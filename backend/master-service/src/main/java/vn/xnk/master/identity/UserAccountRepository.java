package vn.xnk.master.identity;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

/**
 * Tài khoản là dữ liệu quản trị (user:read và user:manage), không bị giới hạn theo chi nhánh;
 * phạm vi áp lên dữ liệu nghiệp vụ, không áp lên danh bạ người dùng.
 */
public interface UserAccountRepository extends JpaRepository<UserAccount, UUID>,
        JpaSpecificationExecutor<UserAccount> {

    Optional<UserAccount> findByKeycloakSub(String keycloakSub);
}
