package vn.xnk.master.tax;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.net.URI;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.master.tax.TaxRateDtos.TaxRateView;
import vn.xnk.master.tax.TaxRateDtos.TaxRateWrite;

/** Biểu thuế theo master-service.yaml (tag tax): /tax-rates và /tax-rates/lookup. */
@Validated
@RestController
@RequestMapping("/api/master/v1/tax-rates")
public class TaxRateController {

    private final TaxRateService taxRates;

    public TaxRateController(TaxRateService taxRates) {
        this.taxRates = taxRates;
    }

    @GetMapping
    @RequiresPermission("tax:read")
    public OffsetPage<TaxRateView> listTaxRates(
            @RequestParam(required = false) String hsCode,
            @RequestParam(required = false) String taxType,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "50") @Min(1) @Max(200) int size) {
        return taxRates.list(hsCode, taxType, page, size);
    }

    @PostMapping
    @RequiresPermission("tax:manage")
    public ResponseEntity<TaxRateView> createTaxRate(@Valid @RequestBody TaxRateWrite body) {
        UUID id = Ids.newUuidV7();
        TaxRateView created = taxRates.create(id, body);
        return ResponseEntity.created(URI.create("/api/master/v1/tax-rates/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @GetMapping("/lookup")
    @RequiresPermission("tax:read")
    public TaxRateView lookupTaxRate(@RequestParam String hsCode, @RequestParam String taxType,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return taxRates.lookup(hsCode, taxType, date)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không có thuế suất hiệu lực cho mã HS này"));
    }
}
