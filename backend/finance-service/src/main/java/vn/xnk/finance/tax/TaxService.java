package vn.xnk.finance.tax;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.util.Ids;
import vn.xnk.common.util.Money;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.finance.common.FinanceProperties;
import vn.xnk.finance.ledger.CurrencyConverter;
import vn.xnk.finance.rate.ExchangeRate;
import vn.xnk.finance.rate.ExchangeRateService;
import vn.xnk.finance.ref.RefOrderRepository;
import vn.xnk.finance.ref.RefTaxRate;
import vn.xnk.finance.ref.RefTaxRateRepository;

/**
 * Tính và lưu thuế (FR-021, R14). Khi đơn được duyệt: ESTIMATE theo ngày đơn. Khi lô hàng sang CUSTOMS_CLEARANCE: FINAL
 * theo ngày áp dụng ({@code xnk.finance.tax.effective-date-basis}, mặc định là ngày thông quan). Mỗi dòng lưu
 * {@code tax_rate_id} để truy vết; biểu thuế đổi sau không làm đổi kết quả đã chốt.
 */
@Service
public class TaxService {

    static final String BASE = "VND";

    /** Dòng hàng đầu vào: id ổn định, mã HS, giá trị dòng. */
    public record Line(UUID orderLineId, String hsCode, BigDecimal value) {
    }

    public record Preview(String hsCode, TaxEngine.TaxLine line) {
    }

    private final TaxCalculationRepository calcs;
    private final RefTaxRateRepository refRates;
    private final RefOrderRepository refOrders;
    private final ExchangeRateService rates;
    private final TaxEngine engine;
    private final FinanceProperties properties;

    public TaxService(TaxCalculationRepository calcs, RefTaxRateRepository refRates, RefOrderRepository refOrders,
            ExchangeRateService rates, TaxEngine engine, FinanceProperties properties) {
        this.calcs = calcs;
        this.refRates = refRates;
        this.refOrders = refOrders;
        this.rates = rates;
        this.engine = engine;
        this.properties = properties;
    }

    /** Ước tính thuế khi đơn được duyệt (ESTIMATE, theo ngày đơn). */
    @Transactional
    public List<TaxCalculation> estimate(UUID orderId, UUID branchId, UUID partnerId, String currency,
            LocalDate orderDate, List<Line> lines) {
        if (calcs.existsByOrderIdAndStage(orderId, TaxCalculation.ESTIMATE)) {
            return List.of();
        }
        List<TaxCalculation> saved = new ArrayList<>();
        for (Line line : lines) {
            for (TaxCalculation calc : compute(orderId, line, currency, orderDate, TaxCalculation.ESTIMATE, branchId,
                    partnerId)) {
                saved.add(calcs.save(calc));
            }
        }
        return saved;
    }

    /**
     * Chốt thuế khi thông quan (FINAL). Chạy lại được: nếu đã có FINAL thì không ghi thêm. Thiếu ước tính (đơn chưa
     * duyệt tới nơi) thì ném lỗi để sự kiện được thử lại.
     */
    @Transactional
    public List<TaxCalculation> finalizeOrder(UUID orderId, LocalDate clearanceDate) {
        if (calcs.existsByOrderIdAndStage(orderId, TaxCalculation.FINAL)) {
            return List.of();
        }
        List<TaxCalculation> estimates = calcs.findAllByOrderIdAndStageAndTaxType(orderId, TaxCalculation.ESTIMATE,
                TaxEngine.IMPORT_DUTY);
        if (estimates.isEmpty()) {
            throw new IllegalStateException("Chưa có thuế ước tính của đơn " + orderId + ": thử lại sau");
        }
        LocalDate orderDate = estimates.get(0).getCalcDate();
        LocalDate date = properties.tax().effectiveDateBasis() == FinanceProperties.EffectiveDateBasis.ORDER_DATE
                ? orderDate : clearanceDate;
        List<TaxCalculation> saved = new ArrayList<>();
        for (TaxCalculation duty : estimates) {
            Line line = new Line(duty.getOrderLineId(), duty.getHsCode(), duty.getBasisAmount());
            for (TaxCalculation calc : compute(orderId, line, duty.getCurrency(), date, TaxCalculation.FINAL,
                    duty.getBranchId(), duty.getPartnerId())) {
                saved.add(calcs.save(calc));
            }
        }
        return saved;
    }

    /** Tính thử thuế cho các dòng, không ghi dữ liệu (finance-service.yaml, previewTax). */
    @Transactional(readOnly = true)
    public List<Preview> preview(String currency, LocalDate calcDate, List<PreviewInput> lines) {
        List<Preview> result = new ArrayList<>();
        for (PreviewInput input : lines) {
            TaxEngine.TaxResult tax = engine.calculate(currency, input.amount(), input.hsCode(), calcDate, lookup());
            result.add(new Preview(input.hsCode(), tax.importDuty()));
            result.add(new Preview(input.hsCode(), tax.vat()));
        }
        return result;
    }

    public record PreviewInput(String hsCode, BigDecimal amount) {
    }

    /** Thuế của một đơn trong phạm vi của người gọi; ngoài phạm vi thì 404. */
    @Transactional(readOnly = true)
    public List<TaxCalculation> forOrder(AccessContext ctx, UUID orderId) {
        refOrders.findScopedById(orderId, ctx).orElseThrow(() ->
                new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đơn hàng"));
        return calcs.findAllByOrderIdOrderByStageAscTaxTypeAsc(orderId);
    }

    /** Tỷ giá của thuế suất: trả về thuế suất (rate) của một dòng đã lưu, để hiển thị. */
    @Transactional(readOnly = true)
    public String rateOf(UUID taxRateId) {
        return refRates.findById(taxRateId).map(RefTaxRate::getRate).map(BigDecimal::toPlainString).orElse(null);
    }

    private List<TaxCalculation> compute(UUID orderId, Line line, String currency, LocalDate date, String stage,
            UUID branchId, UUID partnerId) {
        TaxEngine.TaxResult tax = engine.calculate(currency, line.value(), line.hsCode(), date, lookup());
        ExchangeRate rate = BASE.equals(currency) ? null : rates.requireRate(currency, date);
        List<TaxCalculation> result = new ArrayList<>();
        for (TaxEngine.TaxLine taxLine : List.of(tax.importDuty(), tax.vat())) {
            BigDecimal base = rate == null ? taxLine.taxAmount()
                    : CurrencyConverter.convert(Money.of(taxLine.taxAmount(), currency), rate).baseAmount();
            result.add(new TaxCalculation(Ids.newUuidV7(), orderId, line.orderLineId(), line.hsCode(), taxLine, date,
                    stage, currency, rate == null ? null : rate.getId(), base, branchId, partnerId));
        }
        return result;
    }

    TaxRateLookup lookup() {
        return (hsCode, taxType, date) -> refRates.findEffective(hsCode, taxType, date)
                .map(RefTaxRate::toRow);
    }
}
