package vn.xnk.master.catalog;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.master.catalog.CatalogDtos.CurrencyView;
import vn.xnk.master.catalog.CatalogDtos.HsCodeView;
import vn.xnk.master.catalog.CatalogDtos.ProductView;
import vn.xnk.master.catalog.CatalogDtos.ProductWrite;
import vn.xnk.master.common.ActiveStatus;
import vn.xnk.master.common.CursorSupport;
import vn.xnk.master.common.MasterEventPublisher;

/** Sản phẩm, mã HS và đồng tiền. */
@Service
public class CatalogService {

    private final ProductRepository products;
    private final HsCodeRepository hsCodes;
    private final CurrencyRepository currencies;
    private final MasterEventPublisher events;

    public CatalogService(ProductRepository products, HsCodeRepository hsCodes, CurrencyRepository currencies,
            MasterEventPublisher events) {
        this.products = products;
        this.hsCodes = hsCodes;
        this.currencies = currencies;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public CursorPage<ProductView> listProducts(String hsCode, String q, String cursor, int limit) {
        Specification<Product> spec = CursorSupport.afterCursor(cursor);
        if (hsCode != null && !hsCode.isBlank()) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("hsCode"), hsCode.trim()));
        }
        if (q != null && !q.isBlank()) {
            String pattern = CursorSupport.likePattern(q);
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("sku")), pattern),
                    cb.like(cb.lower(root.get("name")), pattern)));
        }
        CursorPage<Product> page = CursorSupport.page(products, spec, limit);
        return new CursorPage<>(page.items().stream().map(CatalogService::toView).toList(), page.nextCursor());
    }

    @Transactional
    @Audited(action = "product.create", entityType = "Product")
    public ProductView createProduct(UUID id, ProductWrite cmd) {
        if (products.existsBySku(cmd.sku())) {
            throw invalid("sku", "Mã SKU đã tồn tại");
        }
        requireHsCode(cmd.hsCode());
        Product product = new Product(id, cmd.sku(), cmd.name(), cmd.unit(), cmd.hsCode(),
                cmd.status() == null ? ActiveStatus.ACTIVE : cmd.status());
        products.saveAndFlush(product);
        publishChanged(product);
        return toView(product);
    }

    @Transactional
    @Audited(action = "product.update", entityType = "Product")
    public ProductView updateProduct(AccessContext ctx, UUID id, long expectedVersion, ProductWrite cmd) {
        Product product = products.findScopedById(id, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy sản phẩm"));
        if (product.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
        if (!product.getSku().equals(cmd.sku())) {
            throw invalid("sku", "Mã SKU không được đổi");
        }
        requireHsCode(cmd.hsCode());
        product.update(cmd.name(), cmd.unit(), cmd.hsCode(),
                cmd.status() == null ? product.getStatus() : cmd.status());
        products.saveAndFlush(product);
        publishChanged(product);
        return toView(product);
    }

    @Transactional(readOnly = true)
    public OffsetPage<HsCodeView> listHsCodes(String q, int page, int size) {
        Specification<HsCode> spec = (root, query, cb) -> cb.conjunction();
        if (q != null && !q.isBlank()) {
            String pattern = CursorSupport.likePattern(q);
            spec = (root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("code")), pattern),
                    cb.like(cb.lower(root.get("description")), pattern));
        }
        var result = hsCodes.findAll(spec, PageRequest.of(page, size, Sort.by("code")));
        return new OffsetPage<>(result.getContent().stream()
                .map(h -> new HsCodeView(h.getCode(), h.getDescription())).toList(),
                page, size, result.getTotalElements());
    }

    @Transactional(readOnly = true)
    public List<CurrencyView> listCurrencies(AccessContext ctx) {
        return currencies.findAll(ScopeSpecifications.<Currency>of(ctx), Sort.by("id")).stream()
                .map(c -> new CurrencyView(c.getId(), c.getName(), c.getScale()))
                .toList();
    }

    private void requireHsCode(String code) {
        if (!hsCodes.existsByCode(code)) {
            throw invalid("hsCode", "Mã HS không tồn tại: " + code);
        }
    }

    private void publishChanged(Product product) {
        events.publish("product.changed", "Product", product.getId(), Map.of(
                "productId", product.getId().toString(),
                "sku", product.getSku(),
                "name", product.getName(),
                "hsCode", product.getHsCode(),
                "status", product.getStatus().name()));
    }

    static ProductView toView(Product product) {
        return new ProductView(product.getId(), product.getSku(), product.getName(), product.getUnit(),
                product.getHsCode(), product.getStatus(), product.getVersion());
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
