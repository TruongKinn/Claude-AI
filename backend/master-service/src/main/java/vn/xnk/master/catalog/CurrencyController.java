package vn.xnk.master.catalog;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.master.catalog.CatalogDtos.CurrencyView;

/** Đồng tiền (master-service.yaml, /currencies). Chỉ thấy đồng tiền trong phạm vi của người dùng. */
@RestController
@RequestMapping("/api/master/v1/currencies")
public class CurrencyController {

    private final CatalogService catalog;
    private final AccessContextResolver resolver;

    public CurrencyController(CatalogService catalog, AccessContextResolver resolver) {
        this.catalog = catalog;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("product:read")
    public List<CurrencyView> listCurrencies() {
        return catalog.listCurrencies(resolver.current());
    }
}
