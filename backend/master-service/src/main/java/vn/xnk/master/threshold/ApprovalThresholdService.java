package vn.xnk.master.threshold;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.catalog.CurrencyRepository;
import vn.xnk.master.threshold.ThresholdDtos.ThresholdView;
import vn.xnk.master.threshold.ThresholdDtos.ThresholdWrite;

/**
 * Ngưỡng hợp đồng có ngày hiệu lực. {@link #set} là upsert theo (đồng tiền, ngày hiệu lực). {@link #effectiveAt}
 * trả ngưỡng đang hiệu lực vào một ngày, dùng khi contract-service tra ngưỡng khi nộp duyệt (FR-007).
 */
@Service
public class ApprovalThresholdService {

    private final ApprovalThresholdRepository thresholds;
    private final CurrencyRepository currencies;

    public ApprovalThresholdService(ApprovalThresholdRepository thresholds, CurrencyRepository currencies) {
        this.thresholds = thresholds;
        this.currencies = currencies;
    }

    @Transactional(readOnly = true)
    public List<ThresholdView> list() {
        return thresholds.findAllByOrderByCurrencyAscEffectiveFromDesc().stream()
                .map(ApprovalThresholdService::toView)
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<ThresholdView> effectiveAt(String currency, LocalDate date) {
        return thresholds.findFirstByCurrencyAndEffectiveFromLessThanEqualOrderByEffectiveFromDesc(currency, date)
                .map(ApprovalThresholdService::toView);
    }

    @Transactional
    public ThresholdView set(ThresholdWrite cmd) {
        if (!currencies.existsById(cmd.currency())) {
            throw invalid("currency", "Đồng tiền không tồn tại: " + cmd.currency());
        }
        BigDecimal amount = new BigDecimal(cmd.amount()).setScale(4, RoundingMode.UNNECESSARY);
        if (amount.signum() <= 0) {
            throw invalid("amount", "Ngưỡng phải lớn hơn 0");
        }
        ApprovalThreshold row = thresholds
                .findByCurrencyAndEffectiveFrom(cmd.currency(), cmd.effectiveFrom())
                .map(existing -> {
                    existing.changeAmount(amount);
                    return existing;
                })
                .orElseGet(() -> new ApprovalThreshold(Ids.newUuidV7(), cmd.currency(), amount,
                        cmd.effectiveFrom()));
        thresholds.saveAndFlush(row);
        return toView(row);
    }

    private static ThresholdView toView(ApprovalThreshold row) {
        return new ThresholdView(row.getCurrency(), row.getAmount().toPlainString(), row.getEffectiveFrom());
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
