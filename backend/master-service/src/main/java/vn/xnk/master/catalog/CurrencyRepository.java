package vn.xnk.master.catalog;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Đồng tiền đi qua {@link ScopedRepository}: danh sách chỉ gồm đồng tiền trong phạm vi (permissions.md mục 4). */
public interface CurrencyRepository extends JpaRepository<Currency, String>, ScopedRepository<Currency, String> {
}
