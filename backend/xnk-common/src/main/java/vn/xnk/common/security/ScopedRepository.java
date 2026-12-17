package vn.xnk.common.security;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.NoRepositoryBean;

/**
 * Repository nghiệp vụ bắt buộc đi qua {@link AccessContext} (R8). Truy cập theo id ngoài phạm vi
 * trả rỗng, tầng web đổi thành 404 (permissions.md mục 5).
 */
@NoRepositoryBean
public interface ScopedRepository<T, ID> extends JpaSpecificationExecutor<T> {

    default Optional<T> findScopedById(ID id, AccessContext ctx) {
        Specification<T> byId = (root, query, cb) -> cb.equal(root.get("id"), id);
        return findOne(byId.and(ScopeSpecifications.<T>of(ctx)));
    }

    default Page<T> findAllScoped(AccessContext ctx, Pageable pageable) {
        return findAll(ScopeSpecifications.<T>of(ctx), pageable);
    }
}
