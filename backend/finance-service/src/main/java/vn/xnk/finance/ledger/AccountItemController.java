package vn.xnk.finance.ledger;

import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.finance.ledger.LedgerDtos.AccountAging;
import vn.xnk.finance.ledger.LedgerDtos.AccountItemView;
import vn.xnk.finance.ledger.LedgerDtos.DueDateWrite;

/** Công nợ theo finance-service.yaml. Mọi truy vấn áp phạm vi; ngoài phạm vi trả 404. */
@Validated
@RestController
@RequestMapping("/api/finance/v1/account-items")
public class AccountItemController {

    /** Loại công nợ trong tham số lọc; giá trị khác trả 400. */
    public enum Kind {
        AR,
        AP
    }

    private final AccountItemRepository items;
    private final LedgerService ledger;
    private final AccountAgingService aging;
    private final AccessContextResolver resolver;

    public AccountItemController(AccountItemRepository items, LedgerService ledger, AccountAgingService aging,
            AccessContextResolver resolver) {
        this.items = items;
        this.ledger = ledger;
        this.aging = aging;
        this.resolver = resolver;
    }

    @GetMapping
    @RequiresPermission("finance:view")
    public OffsetPage<AccountItemView> listAccountItems(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String kind,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID branchId) {
        AccessContext ctx = resolver.current();
        Specification<AccountItem> spec = ScopeSpecifications.<AccountItem>of(ctx)
                .and(ScopeSpecifications.narrowToBranch(branchId));
        if (kind != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("kind"), kind));
        }
        if (status != null) {
            spec = spec.and((root, q, cb) -> cb.equal(root.get("status"), status));
        }
        var result = items.findAll(spec, PageRequest.of(page, size, Sort.by("txnDate").descending()
                .and(Sort.by("id"))));
        return new OffsetPage<>(result.getContent().stream().map(AccountItemView::of).toList(), page, size,
                result.getTotalElements());
    }

    @GetMapping("/{id}")
    @RequiresPermission("finance:view")
    public AccountItemView getAccountItem(@PathVariable UUID id) {
        return items.findScopedById(id, resolver.current()).map(AccountItemView::of)
                .orElseThrow(LedgerService::notFound);
    }

    /** Tuổi nợ theo đối tác và đồng tiền. Đường dẫn cố định nên Spring ưu tiên hơn {@code /{id}}. */
    @GetMapping("/aging")
    @RequiresPermission("finance:view")
    public AccountAging getAccountAging(@RequestParam(required = false) Kind kind,
            @RequestParam(required = false) UUID partnerId,
            @RequestParam(required = false) String currency,
            @RequestParam(required = false) UUID branchId) {
        return aging.aging(resolver.current(), new AccountAgingService.AgingFilter(kind == null ? null : kind.name(),
                partnerId, currency, branchId));
    }

    @PutMapping("/{id}/due-date")
    @RequiresPermission("payment:record")
    public AccountItemView setAccountItemDueDate(@PathVariable UUID id, @Valid @RequestBody DueDateWrite body) {
        return AccountItemView.of(ledger.changeDueDate(resolver.current(), id, body.dueDate(), body.reason().trim()));
    }

    /** Tổng số còn phải thu/trả theo loại và đồng tiền, trong phạm vi của người gọi. */
    @GetMapping("/summary")
    @RequiresPermission("finance:view")
    public Map<String, Object> getAccountSummary() {
        Map<String, BigDecimal> totals = new LinkedHashMap<>();
        for (AccountItem item : items.findAll(ScopeSpecifications.of(resolver.current()))) {
            if (AccountItem.OPEN.equals(item.getStatus()) || AccountItem.PARTIAL.equals(item.getStatus())) {
                totals.merge(item.getKind() + ":" + item.getCurrency(), item.getOutstandingAmount(), BigDecimal::add);
            }
        }
        Map<String, Object> summary = new LinkedHashMap<>();
        totals.forEach((key, value) -> summary.put(key, value.toPlainString()));
        return summary;
    }
}
