package vn.xnk.platform.search;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.xnk.common.security.ScopedRepository;

/** Bản ghi tìm kiếm. Mọi truy vấn cho người dùng đi qua {@link vn.xnk.common.security.AccessContext} (R8). */
public interface SearchDocumentRepository extends JpaRepository<SearchDocument, UUID>,
        ScopedRepository<SearchDocument, UUID> {
}
