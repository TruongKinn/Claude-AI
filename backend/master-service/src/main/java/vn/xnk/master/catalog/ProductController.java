package vn.xnk.master.catalog;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.master.catalog.CatalogDtos.ProductView;
import vn.xnk.master.catalog.CatalogDtos.ProductWrite;

/** Sản phẩm (master-service.yaml, /products). */
@RestController
@RequestMapping("/api/master/v1/products")
public class ProductController {

    private final CatalogService catalog;
    private final AccessContextResolver resolver;

    public ProductController(CatalogService catalog, AccessContextResolver resolver) {
        this.catalog = catalog;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("product:read")
    public CursorPage<ProductView> listProducts(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) String hsCode,
            @RequestParam(required = false) String q) {
        return catalog.listProducts(hsCode, q, cursor, CursorPage.normalizeLimit(limit));
    }

    @PostMapping
    @RequiresPermission("product:manage")
    public ResponseEntity<ProductView> createProduct(@Valid @RequestBody ProductWrite body) {
        UUID id = Ids.newUuidV7();
        ProductView created = catalog.createProduct(id, body);
        return ResponseEntity.created(URI.create("/api/master/v1/products/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @PatchMapping("/{id}")
    @RequiresPermission("product:manage")
    public ResponseEntity<ProductView> updateProduct(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody ProductWrite body) {
        ProductView updated = catalog.updateProduct(resolver.current(), id, ETagSupport.requireVersion(ifMatch),
                body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }
}
