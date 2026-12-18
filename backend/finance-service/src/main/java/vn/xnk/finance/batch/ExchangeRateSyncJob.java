package vn.xnk.finance.batch;

import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Component;
import vn.xnk.finance.common.FinanceProperties;
import vn.xnk.finance.rate.ExchangeRateProvider;
import vn.xnk.finance.rate.ExchangeRateService;

/**
 * Đồng bộ tỷ giá từ các nguồn tự động, rồi cảnh báo đồng tiền quá hạn (FR-020). Không có nguồn tự động thì chỉ cảnh báo.
 */
@Component
public class ExchangeRateSyncJob {

    private final List<ExchangeRateProvider> providers;
    private final ExchangeRateService rates;
    private final FinanceProperties properties;

    public ExchangeRateSyncJob(List<ExchangeRateProvider> providers, ExchangeRateService rates,
            FinanceProperties properties) {
        this.providers = providers;
        this.rates = rates;
        this.properties = properties;
    }

    public void run(LocalDate date) {
        List<String> tracked = properties.exchangeRate().trackedCurrencies();
        for (ExchangeRateProvider provider : providers) {
            if (provider.automatic()) {
                rates.applyFeed(provider, date, tracked);
            }
        }
        rates.overdueCurrencies(date, tracked, properties.exchangeRate().overdueAfterDays());
    }
}
