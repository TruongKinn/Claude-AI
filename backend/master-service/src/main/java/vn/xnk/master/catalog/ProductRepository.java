package vn.xnk.master.catalog;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Sản phẩm không có chiều phạm vi (danh mục dùng chung); vẫn đi qua ScopedRepository cho thống nhất. */
public interface ProductRepository extends JpaRepository<Product, UUID>, ScopedRepository<Product, UUID> {

    boolean existsBySku(String sku);
}
