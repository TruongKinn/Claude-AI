package vn.xnk.master.catalog;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.master.catalog.CatalogDtos.HsCodeView;

/** Mã HS (master-service.yaml, /hs-codes). Danh mục nhỏ, phân trang theo offset. */
@Validated
@RestController
@RequestMapping("/api/master/v1/hs-codes")
public class HsCodeController {

    private final CatalogService catalog;

    public HsCodeController(CatalogService catalog) {
        this.catalog = catalog;
    }

    @GetMapping
    @RequiresPermission("product:read")
    public OffsetPage<HsCodeView> listHsCodes(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "50") @Min(1) @Max(200) int size,
            @RequestParam(required = false) String q) {
        return catalog.listHsCodes(q, page, size);
    }
}
