package vn.xnk.trade.config;

import java.time.Clock;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Quét entity và repository của trade-service. Transaction bao ngoài aspect kiểm toán, vì {@code @Audited} phát
 * sự kiện qua outbox kiểu MANDATORY (R11, FR-030).
 */
@Configuration(proxyBeanMethods = false)
@EntityScan(basePackages = "vn.xnk.trade")
@EnableJpaRepositories(basePackages = "vn.xnk.trade")
@EnableTransactionManagement(order = Ordered.HIGHEST_PRECEDENCE)
public class TradePersistenceConfig {

    /** Đồng hồ hệ thống; test thay bằng đồng hồ cố định. Ngày nghiệp vụ tính theo Asia/Ho_Chi_Minh. */
    @Bean
    public Clock tradeClock() {
        return Clock.systemUTC();
    }
}
