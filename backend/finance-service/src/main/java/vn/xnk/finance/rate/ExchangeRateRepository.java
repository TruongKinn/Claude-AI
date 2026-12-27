package vn.xnk.finance.rate;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface ExchangeRateRepository extends JpaRepository<ExchangeRate, UUID>, JpaSpecificationExecutor<ExchangeRate> {

    /** Tỷ giá đúng ngày; nhiều nguồn cùng ngày thì lấy bản tải về sau cùng. */
    Optional<ExchangeRate> findFirstByCurrencyAndRateDateOrderByFetchedAtDesc(String currency, LocalDate rateDate);

    /** Tỷ giá gần nhất trước một ngày (dùng khi mang sang). */
    Optional<ExchangeRate> findFirstByCurrencyAndRateDateLessThanOrderByRateDateDescFetchedAtDesc(String currency,
            LocalDate rateDate);

    Optional<ExchangeRate> findFirstByCurrencyAndRateDateAndSource(String currency, LocalDate rateDate, String source);

    List<ExchangeRate> findAllByCurrencyAndRateDateBetweenOrderByRateDateAscFetchedAtAsc(String currency,
            LocalDate from, LocalDate to);

    Optional<ExchangeRate> findFirstByCurrencyOrderByRateDateDesc(String currency);
}
