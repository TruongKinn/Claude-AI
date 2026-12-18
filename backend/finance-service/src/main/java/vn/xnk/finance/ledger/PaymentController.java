package vn.xnk.finance.ledger;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.finance.ledger.LedgerDtos.AllocationView;
import vn.xnk.finance.ledger.LedgerDtos.PaymentView;
import vn.xnk.finance.ledger.LedgerDtos.PaymentWrite;

/** Thanh toán theo finance-service.yaml. Ghi thanh toán cần Idempotency-Key (xem application.yml). */
@Validated
@RestController
@RequestMapping("/api/finance/v1/payments")
public class PaymentController {

    private final LedgerService ledger;
    private final PaymentRepository payments;
    private final PaymentAllocationRepository allocations;
    private final AccessContextResolver resolver;

    public PaymentController(LedgerService ledger, PaymentRepository payments, PaymentAllocationRepository allocations,
            AccessContextResolver resolver) {
        this.ledger = ledger;
        this.payments = payments;
        this.allocations = allocations;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("finance:view")
    public OffsetPage<PaymentView> listPayments(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        AccessContext ctx = resolver.current();
        var result = payments.findAllScoped(ctx, PageRequest.of(page, size, Sort.by("paidAt").descending()
                .and(Sort.by("id"))));
        return new OffsetPage<>(result.getContent().stream().map(p -> view(p, allocations.findAllByPaymentId(p.getId())))
                .toList(), page, size, result.getTotalElements());
    }

    @PostMapping
    @RequiresPermission("payment:record")
    @ResponseStatus(HttpStatus.CREATED)
    public PaymentView recordPayment(@Valid @RequestBody PaymentWrite body) {
        AccessContext ctx = resolver.current();
        List<LedgerService.Allocation> allocs = body.allocations().stream()
                .map(a -> new LedgerService.Allocation(a.accountItemId(), a.amount())).toList();
        LedgerService.PostedPayment posted = ledger.post(ctx, new LedgerService.Posting(body.direction(),
                body.partnerId(), body.branchId(), body.currency(), body.amount(), body.paidAt(), allocs,
                LedgerService.METHOD_MANUAL, null));
        return view(posted.payment(), posted.allocations());
    }

    private static PaymentView view(Payment p, List<PaymentAllocation> allocs) {
        return new PaymentView(p.getId(), p.getDirection(), p.getPartnerId(), p.getBranchId(), p.getCurrency(),
                p.getAmount().toPlainString(), p.getPaidAt(), p.getMethod(),
                allocs.stream().map(a -> new AllocationView(a.getAccountItemId(), a.getAmount().toPlainString(),
                        a.getRateId(), a.getBaseAmount() == null ? null : a.getBaseAmount().toPlainString())).toList());
    }
}
