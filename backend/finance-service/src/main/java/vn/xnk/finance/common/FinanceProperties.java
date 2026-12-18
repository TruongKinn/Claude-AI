package vn.xnk.finance.common;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cấu hình của finance-service (application.yml, prefix {@code xnk.finance}).
 *
 * @param exchangeRate tỷ giá: đồng tiền gốc, danh sách đồng tiền theo dõi, số ngày quá hạn để cảnh báo (R13, FR-020)
 * @param tax          thuế: ngày áp dụng biểu thuế (R14, FR-021)
 * @param jobs         job theo lịch
 */
@ConfigurationProperties(prefix = "xnk.finance")
public record FinanceProperties(ExchangeRateProperties exchangeRate, TaxProperties tax, JobProperties jobs) {

    public FinanceProperties {
        exchangeRate = exchangeRate == null ? new ExchangeRateProperties(null, null, 0) : exchangeRate;
        tax = tax == null ? new TaxProperties(null) : tax;
        jobs = jobs == null ? new JobProperties(true) : jobs;
    }

    public record ExchangeRateProperties(String baseCurrency, List<String> trackedCurrencies, Integer overdueAfterDays) {

        public ExchangeRateProperties {
            baseCurrency = baseCurrency == null ? "VND" : baseCurrency;
            trackedCurrencies = trackedCurrencies == null || trackedCurrencies.isEmpty() ? List.of("USD")
                    : List.copyOf(trackedCurrencies);
            overdueAfterDays = overdueAfterDays == null || overdueAfterDays <= 0 ? 2 : overdueAfterDays;
        }
    }

    public record TaxProperties(EffectiveDateBasis effectiveDateBasis) {

        public TaxProperties {
            effectiveDateBasis = effectiveDateBasis == null ? EffectiveDateBasis.CUSTOMS_CLEARANCE : effectiveDateBasis;
        }
    }

    /** Ngày dùng để tra biểu thuế khi chốt thuế FINAL: ngày thông quan (mặc định, R14) hoặc ngày đơn. */
    public enum EffectiveDateBasis {
        CUSTOMS_CLEARANCE,
        ORDER_DATE
    }

    public record JobProperties(boolean schedulerEnabled) {
    }
}
