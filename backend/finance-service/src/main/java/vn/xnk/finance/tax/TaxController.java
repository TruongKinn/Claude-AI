package vn.xnk.finance.tax;

import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.finance.tax.TaxDtos.PreviewRequest;
import vn.xnk.finance.tax.TaxDtos.TaxCalculationView;
import vn.xnk.finance.tax.TaxService.PreviewInput;

/** Thuế theo finance-service.yaml: tính thử và thuế của một đơn. */
@Validated
@RestController
@RequestMapping("/api/finance/v1")
public class TaxController {

    private final TaxService tax;
    private final AccessContextResolver resolver;

    public TaxController(TaxService tax, AccessContextResolver resolver) {
        this.tax = tax;
        this.resolver = resolver;
    }

    @PostMapping("/tax-calculations/preview")
    @RequiresPermission("finance:view")
    public List<TaxCalculationView> previewTax(@Valid @RequestBody PreviewRequest body) {
        List<PreviewInput> lines = body.lines().stream()
                .map(l -> new PreviewInput(l.hsCode(), new BigDecimal(l.amount())))
                .toList();
        return tax.preview(body.currency(), body.calcDate(), lines).stream()
                .map(p -> new TaxCalculationView(null, p.hsCode(), p.line().taxType(), p.line().taxRateId(),
                        p.line().rate().toPlainString(), p.line().basisAmount().toPlainString(),
                        p.line().taxAmount().toPlainString(), body.currency(), null, null, body.calcDate(),
                        TaxCalculation.ESTIMATE))
                .toList();
    }

    @GetMapping("/orders/{id}/tax-calculations")
    @RequiresPermission("finance:view")
    public List<TaxCalculationView> listOrderTaxCalculations(@PathVariable UUID id) {
        return tax.forOrder(resolver.current(), id).stream()
                .map(c -> new TaxCalculationView(c.getOrderLineId(), c.getHsCode(), c.getTaxType(),
                        c.getTaxRateId(), tax.rateOf(c.getTaxRateId()), c.getBasisAmount().toPlainString(),
                        c.getTaxAmount().toPlainString(), c.getCurrency(),
                        c.getRateId(), c.getBaseTaxAmount() == null ? null : c.getBaseTaxAmount().toPlainString(),
                        c.getCalcDate(), c.getStage()))
                .toList();
    }
}
