package vn.xnk.finance.common;

import java.time.Clock;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Quét entity và repository của finance-service. xnk-common chỉ quét {@code vn.xnk.common}.
 * Transaction bao ngoài aspect kiểm toán, như các service khác.
 */
@Configuration(proxyBeanMethods = false)
@EntityScan(basePackages = "vn.xnk.finance")
@EnableJpaRepositories(basePackages = "vn.xnk.finance")
@EnableConfigurationProperties(FinanceProperties.class)
@EnableTransactionManagement(order = Ordered.HIGHEST_PRECEDENCE)
public class FinancePersistenceConfig {

    /** Đồng hồ hệ thống cho mốc thời gian nghiệp vụ; test thay bằng đồng hồ cố định. */
    @Bean
    public Clock financeClock() {
        return Clock.systemUTC();
    }
}
