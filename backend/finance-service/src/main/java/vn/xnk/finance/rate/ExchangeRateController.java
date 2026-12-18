package vn.xnk.finance.rate;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.io.IOException;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.finance.common.JobRef;
import vn.xnk.finance.rate.CsvRateProvider.CsvRow;
import vn.xnk.finance.rate.ExchangeRateDtos.ExchangeRateWrite;

/** Tỷ giá theo finance-service.yaml, phần /exchange-rates. */
@Validated
@RestController
@RequestMapping("/api/finance/v1/exchange-rates")
public class ExchangeRateController {

    private final ExchangeRateService rates;
    private final CsvRateProvider csv;
    private final AccessContextResolver resolver;

    public ExchangeRateController(ExchangeRateService rates, CsvRateProvider csv, AccessContextResolver resolver) {
        this.rates = rates;
        this.csv = csv;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("finance:view")
    public OffsetPage<ExchangeRateView> listExchangeRates(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "50") @Min(1) @Max(200) int size,
            @RequestParam(required = false) String currency,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate rateDateFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate rateDateTo) {
        return rates.list(currency, rateDateFrom, rateDateTo, page, size);
    }

    @PutMapping
    @RequiresPermission("rate:manage")
    public ExchangeRateView setManualExchangeRate(@Valid @RequestBody ExchangeRateWrite body) {
        return rates.setManual(resolver.current().userId(), body);
    }

    @GetMapping("/lookup")
    @RequiresPermission("finance:view")
    public ExchangeRateView lookupExchangeRate(@RequestParam String currency,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return rates.lookup(currency, date)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Chưa có tỷ giá cho đồng tiền và ngày này"));
    }

    @PostMapping("/imports")
    @RequiresPermission("rate:manage")
    public ResponseEntity<JobRef> importExchangeRatesCsv(@RequestParam("file") MultipartFile file) throws IOException {
        java.util.List<CsvRow> rows = csv.parse(file.getInputStream());
        rates.importCsv(resolver.current().userId(), rows);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(new JobRef(vn.xnk.common.util.Ids.newUuidV7(), "DONE"));
    }
}
