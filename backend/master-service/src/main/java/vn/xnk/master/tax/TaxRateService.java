package vn.xnk.master.tax;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.util.BusinessDates;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.master.catalog.HsCodeRepository;
import vn.xnk.master.common.MasterEventPublisher;
import vn.xnk.master.tax.TaxRateDtos.TaxRateView;
import vn.xnk.master.tax.TaxRateDtos.TaxRateWrite;

/**
 * Biểu thuế có ngày hiệu lực (FR-021, R14). Khoảng ngày không được chồng lấn: kiểm trước bằng mã để trả lỗi rõ
 * ràng, và ràng buộc loại trừ trong cơ sở dữ liệu là lớp chặn cuối. Mỗi thay đổi phát {@code tax_rate.changed}.
 */
@Service
public class TaxRateService {

    static final String EVENT = "tax_rate.changed";

    private final TaxRateRepository rates;
    private final HsCodeRepository hsCodes;
    private final MasterEventPublisher events;

    public TaxRateService(TaxRateRepository rates, HsCodeRepository hsCodes, MasterEventPublisher events) {
        this.rates = rates;
        this.hsCodes = hsCodes;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public OffsetPage<TaxRateView> list(String hsCode, String taxType, int page, int size) {
        Specification<TaxRate> spec = (root, query, cb) -> cb.conjunction();
        if (hsCode != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("hsCode"), hsCode));
        }
        if (taxType != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("taxType"), taxType));
        }
        var result = rates.findAll(spec,
                PageRequest.of(page, size, Sort.by("hsCode").and(Sort.by("taxType")).and(Sort.by("effectiveFrom"))));
        return new OffsetPage<>(result.getContent().stream().map(TaxRateService::toView).toList(), page, size,
                result.getTotalElements());
    }

    /** Thuế suất đang hiệu lực vào {@code day}; trống nếu không có khoảng nào bao ngày đó. */
    @Transactional(readOnly = true)
    public Optional<TaxRateView> lookup(String hsCode, String taxType, LocalDate day) {
        return rates.findEffective(hsCode, taxType, day).map(TaxRateService::toView);
    }

    @Transactional
    public TaxRateView create(UUID id, TaxRateWrite cmd) {
        if (!hsCodes.existsByCode(cmd.hsCode())) {
            throw invalid("hsCode", "Mã HS không tồn tại: " + cmd.hsCode());
        }
        if (cmd.effectiveTo() != null && cmd.effectiveTo().isBefore(cmd.effectiveFrom())) {
            throw invalid("effectiveTo", "Ngày kết thúc phải không trước ngày bắt đầu");
        }
        BigDecimal rate = new BigDecimal(cmd.rate()).setScale(6, RoundingMode.UNNECESSARY);
        for (TaxRate existing : rates.findAllByHsCodeAndTaxType(cmd.hsCode(), cmd.taxType())) {
            if (BusinessDates.rangesOverlap(cmd.effectiveFrom(), cmd.effectiveTo(), existing.getEffectiveFrom(),
                    existing.getEffectiveTo())) {
                throw invalid("effectiveFrom", "Khoảng ngày chồng lấn với biểu thuế hiện có");
            }
        }
        TaxRate row = new TaxRate(id, cmd.hsCode(), cmd.taxType(), rate, cmd.effectiveFrom(), cmd.effectiveTo());
        try {
            rates.saveAndFlush(row);
        } catch (DataIntegrityViolationException ex) {
            throw invalid("effectiveFrom", "Khoảng ngày chồng lấn với biểu thuế hiện có");
        }
        publishChanged(row);
        return toView(row);
    }

    private void publishChanged(TaxRate row) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("taxRateId", row.getId().toString());
        payload.put("hsCode", row.getHsCode());
        payload.put("taxType", row.getTaxType());
        payload.put("rate", row.getRate().toPlainString());
        payload.put("effectiveFrom", row.getEffectiveFrom().toString());
        if (row.getEffectiveTo() != null) {
            payload.put("effectiveTo", row.getEffectiveTo().toString());
        }
        events.publish(EVENT, "TaxRate", row.getId(), payload);
    }

    static TaxRateView toView(TaxRate row) {
        return new TaxRateView(row.getId(), row.getHsCode(), row.getTaxType(), row.getRate().toPlainString(),
                row.getEffectiveFrom(), row.getEffectiveTo(), row.getVersion());
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
