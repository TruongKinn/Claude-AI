package vn.xnk.finance.rate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import vn.xnk.finance.common.FinanceEventPublisher;

/**
 * Tra tỷ giá theo ngày và mang sang khi nguồn lỗi (R13, FR-019, FR-020). Repository được thay bằng mock: test chỉ
 * kiểm logic chọn dòng và đánh dấu {@code is_carried_over}.
 */
class ExchangeRateLookupTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 18);
    private static final Instant NOW = Instant.parse("2026-12-18T03:00:00Z");

    private final ExchangeRateRepository rates = mock(ExchangeRateRepository.class);
    private final FinanceEventPublisher events = mock(FinanceEventPublisher.class);
    private final ExchangeRateService service = new ExchangeRateService(rates, events,
            Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void lookupReturnsTheRateOfTheExactDateAndIsNotCarriedOver() {
        ExchangeRate exact = rate("USD", DAY, "25430.12500000", false);
        when(rates.findFirstByCurrencyAndRateDateOrderByFetchedAtDesc("USD", DAY)).thenReturn(Optional.of(exact));

        ExchangeRateView view = service.lookup("USD", DAY).orElseThrow();

        assertThat(view.id()).isEqualTo(exact.getId());
        assertThat(view.rateDate()).isEqualTo(DAY);
        assertThat(view.rateToBase()).isEqualTo("25430.12500000");
        assertThat(view.carriedOver()).isFalse();
    }

    @Test
    void lookupFallsBackToTheNearestEarlierRateFlaggedAsCarriedOver() {
        LocalDate previous = DAY.minusDays(2);
        ExchangeRate earlier = rate("USD", previous, "25000.00000000", false);
        when(rates.findFirstByCurrencyAndRateDateOrderByFetchedAtDesc("USD", DAY)).thenReturn(Optional.empty());
        when(rates.findFirstByCurrencyAndRateDateLessThanOrderByRateDateDescFetchedAtDesc("USD", DAY))
                .thenReturn(Optional.of(earlier));

        ExchangeRateView view = service.lookup("USD", DAY).orElseThrow();

        assertThat(view.rateDate()).isEqualTo(previous);
        assertThat(view.rateToBase()).isEqualTo("25000.00000000");
        assertThat(view.carriedOver()).isTrue();
    }

    @Test
    void whenTheSourceFailsTheDayIsCarriedOverWithTheFlagSet() {
        ExchangeRate yesterday = rate("USD", DAY.minusDays(1), "25000.00000000", false);
        when(rates.findFirstByCurrencyAndRateDateLessThanOrderByRateDateDescFetchedAtDesc("USD", DAY))
                .thenReturn(Optional.of(yesterday));
        when(rates.findFirstByCurrencyAndRateDateAndSource(anyString(), any(), anyString()))
                .thenReturn(Optional.empty());
        ExchangeRateProvider failing = new ExchangeRateProvider() {
            @Override
            public String source() {
                return "FEED-X";
            }

            @Override
            public boolean automatic() {
                return true;
            }

            @Override
            public List<RateQuote> fetch(LocalDate date) {
                throw new RateSourceException("nguồn không phản hồi");
            }
        };

        service.applyFeed(failing, DAY, List.of("USD"));

        ArgumentCaptor<ExchangeRate> saved = ArgumentCaptor.forClass(ExchangeRate.class);
        verify(rates).save(saved.capture());
        ExchangeRate carried = saved.getValue();
        assertThat(carried.getRateDate()).isEqualTo(DAY);
        assertThat(carried.getRateToBase()).isEqualByComparingTo("25000.00000000");
        assertThat(carried.isCarriedOver()).isTrue();
        assertThat(carried.getSource()).isEqualTo("FEED-X");
    }

    private static ExchangeRate rate(String currency, LocalDate date, String rateToBase, boolean carried) {
        return new ExchangeRate(UUID.randomUUID(), null, currency, date, new BigDecimal(rateToBase), "TEST",
                carried, !carried, NOW);
    }
}
