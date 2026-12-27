package vn.xnk.finance.rate;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.common.web.OffsetPage;
import vn.xnk.finance.common.FinanceEventPublisher;
import vn.xnk.finance.common.FinanceSystem;
import vn.xnk.finance.rate.ExchangeRateDtos.ExchangeRateWrite;
import vn.xnk.finance.rate.CsvRateProvider.CsvRow;

/**
 * Tỷ giá: tra theo ngày, nhập tay, mang sang khi nguồn lỗi, cảnh báo khi quá hạn (R13, FR-019, FR-020, FR-023).
 * Mỗi lần có tỷ giá mới hoặc đổi tay phát {@code exchange_rate.updated}.
 */
@Service
public class ExchangeRateService {

    private static final Logger log = LoggerFactory.getLogger(ExchangeRateService.class);
    static final String EVENT = "exchange_rate.updated";

    private final ExchangeRateRepository rates;
    private final FinanceEventPublisher events;
    private final Clock clock;

    public ExchangeRateService(ExchangeRateRepository rates, FinanceEventPublisher events, Clock clock) {
        this.rates = rates;
        this.events = events;
        this.clock = clock;
    }

    /** Tỷ giá đúng ngày, nếu không có thì tỷ giá gần nhất trước đó (mang sang). Trống nếu chưa có dòng nào. */
    @Transactional(readOnly = true)
    public Optional<ExchangeRate> find(String currency, LocalDate date) {
        return rates.findFirstByCurrencyAndRateDateOrderByFetchedAtDesc(currency, date)
                .or(() -> rates.findFirstByCurrencyAndRateDateLessThanOrderByRateDateDescFetchedAtDesc(currency, date));
    }

    public record RateKey(String currency, LocalDate date) {
    }

    /**
     * Như {@link #find} cho nhiều cặp (đồng tiền, ngày) với số truy vấn cố định mỗi đồng tiền. Cặp không có tỷ giá nào thì
     * không có trong kết quả.
     */
    @Transactional(readOnly = true)
    public Map<RateKey, ExchangeRate> findAll(Collection<RateKey> keys) {
        Map<String, TreeSet<LocalDate>> datesByCurrency = new HashMap<>();
        keys.forEach(k -> datesByCurrency.computeIfAbsent(k.currency(), c -> new TreeSet<>()).add(k.date()));
        Map<RateKey, ExchangeRate> result = new HashMap<>();
        datesByCurrency.forEach((currency, dates) -> {
            LocalDate from = find(currency, dates.first()).map(ExchangeRate::getRateDate).orElse(dates.first());
            TreeMap<LocalDate, ExchangeRate> byDate = new TreeMap<>();
            // Cùng ngày nhiều nguồn: bản tải về sau cùng ghi đè, đúng quy tắc của find.
            rates.findAllByCurrencyAndRateDateBetweenOrderByRateDateAscFetchedAtAsc(currency, from, dates.last())
                    .forEach(r -> byDate.put(r.getRateDate(), r));
            for (LocalDate date : dates) {
                Map.Entry<LocalDate, ExchangeRate> entry = byDate.floorEntry(date);
                if (entry != null) {
                    result.put(new RateKey(currency, date), entry.getValue());
                }
            }
        });
        return result;
    }

    /** Như {@link #find} nhưng ném lỗi khi không có tỷ giá nào: giao dịch không được ghi sổ với tỷ giá thiếu. */
    @Transactional(readOnly = true)
    public ExchangeRate requireRate(String currency, LocalDate date) {
        return find(currency, date).orElseThrow(() -> new ExchangeRateMissingException(currency, date));
    }

    @Transactional(readOnly = true)
    public Optional<ExchangeRateView> lookup(String currency, LocalDate date) {
        return find(currency, date).map(rate -> ExchangeRateView.of(rate, date));
    }

    @Transactional(readOnly = true)
    public OffsetPage<ExchangeRateView> list(String currency, LocalDate from, LocalDate to, int page, int size) {
        Specification<ExchangeRate> spec = (root, query, cb) -> cb.conjunction();
        if (currency != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("currency"), currency));
        }
        if (from != null) {
            spec = spec.and((root, query, cb) -> cb.greaterThanOrEqualTo(root.get("rateDate"), from));
        }
        if (to != null) {
            spec = spec.and((root, query, cb) -> cb.lessThanOrEqualTo(root.get("rateDate"), to));
        }
        var result = rates.findAll(spec, PageRequest.of(page, size,
                Sort.by("rateDate").descending().and(Sort.by("currency"))));
        return new OffsetPage<>(result.getContent().stream().map(ExchangeRateView::of).toList(), page, size,
                result.getTotalElements());
    }

    @Transactional
    public ExchangeRateView setManual(UUID actorId, ExchangeRateWrite cmd) {
        if (cmd.rateToBase().signum() <= 0) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                    .withFieldError("rateToBase", "Tỷ giá phải lớn hơn 0");
        }
        ExchangeRate row = upsert(actorId, ManualRateProvider.SOURCE, cmd.currency(), cmd.rateDate(),
                cmd.rateToBase(), false, true);
        return ExchangeRateView.of(row);
    }

    /** Nạp tỷ giá từ CSV (R13): mỗi dòng là một bản ghi của nguồn CSV, ghi đè bản cùng ngày. */
    @Transactional
    public int importCsv(UUID actorId, List<CsvRow> csvRows) {
        for (CsvRow row : csvRows) {
            if (row.rateToBase().signum() <= 0) {
                throw new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ")
                        .withFieldError("rate_to_base", "Tỷ giá phải lớn hơn 0");
            }
            upsert(actorId, CsvRateProvider.SOURCE, row.currency(), row.rateDate(), row.rateToBase(), false, false);
        }
        return csvRows.size();
    }

    /**
     * Áp dụng một nguồn cho một ngày. Nguồn trả tỷ giá thì ghi từng đồng tiền. Nguồn lỗi thì mang sang tỷ giá gần nhất
     * của từng đồng tiền, đánh dấu {@code is_carried_over}; không ghi tỷ giá rỗng (R13).
     */
    @Transactional
    public FeedOutcome applyFeed(ExchangeRateProvider provider, LocalDate date, List<String> currencies) {
        int stored = 0;
        int carried = 0;
        List<RateQuote> quotes;
        try {
            quotes = provider.fetch(date);
        } catch (RateSourceException ex) {
            log.warn("Nguồn {} lỗi ngày {}, mang sang tỷ giá gần nhất: {}", provider.source(), date, ex.getMessage());
            for (String currency : currencies) {
                Optional<ExchangeRate> previous = rates.findFirstByCurrencyAndRateDateLessThanOrderByRateDateDescFetchedAtDesc(
                        currency, date);
                if (previous.isPresent()) {
                    upsert(FinanceSystem.ACTOR, provider.source(), currency, date, previous.get().getRateToBase(),
                            true, false);
                    carried++;
                } else {
                    log.warn("Chưa có tỷ giá trước đó cho {} nên không mang sang được", currency);
                }
            }
            return new FeedOutcome(stored, carried);
        }
        for (RateQuote quote : quotes) {
            if (currencies.contains(quote.currency())) {
                upsert(FinanceSystem.ACTOR, provider.source(), quote.currency(), date, quote.rateToBase(), false, false);
                stored++;
            }
        }
        return new FeedOutcome(stored, carried);
    }

    /** Các đồng tiền chưa có tỷ giá mới trong quá hạn (FR-020). Ghi cảnh báo, trả về danh sách. */
    @Transactional(readOnly = true)
    public List<String> overdueCurrencies(LocalDate asOf, List<String> currencies, int afterDays) {
        List<String> overdue = new ArrayList<>();
        for (String currency : currencies) {
            Optional<ExchangeRate> latest = rates.findFirstByCurrencyOrderByRateDateDesc(currency);
            if (latest.isEmpty() || latest.get().getRateDate().isBefore(asOf.minusDays(afterDays))) {
                overdue.add(currency);
                log.warn("Tỷ giá {} quá hạn cập nhật, dòng mới nhất: {}", currency,
                        latest.map(r -> r.getRateDate().toString()).orElse("chưa có"));
            }
        }
        return overdue;
    }

    public record FeedOutcome(int stored, int carriedOver) {
    }

    private ExchangeRate upsert(UUID actorId, String source, String currency, LocalDate date, BigDecimal rate,
            boolean carried, boolean manual) {
        Instant now = Instant.now(clock);
        ExchangeRate row = rates.findFirstByCurrencyAndRateDateAndSource(currency, date, source)
                .map(existing -> {
                    existing.update(rate, carried, manual, now, actorId);
                    return existing;
                })
                .orElseGet(() -> new ExchangeRate(Ids.newUuidV7(), actorId, currency, date, rate, source, carried,
                        manual, now));
        rates.save(row);
        publishUpdated(row, actorId);
        return row;
    }

    private void publishUpdated(ExchangeRate row, UUID actorId) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("currency", row.getCurrency());
        payload.put("rateDate", row.getRateDate().toString());
        payload.put("rateToBase", row.getRateToBase().toPlainString());
        payload.put("source", row.getSource());
        payload.put("isCarriedOver", row.isCarriedOver());
        EventEnvelope.Actor actor = actorId == null || FinanceSystem.ACTOR.equals(actorId)
                ? EventEnvelope.Actor.system("finance-service")
                : EventEnvelope.Actor.user(actorId, null, null);
        events.publish(EVENT, "ExchangeRate", row.getId(), actor, payload);
    }
}
