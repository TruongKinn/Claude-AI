package vn.xnk.logistics.config;

import java.time.Clock;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import vn.xnk.logistics.scan.ClamAvProperties;
import vn.xnk.logistics.storage.MinioProperties;

/**
 * Quét entity và repository của logistics-service. xnk-common chỉ quét {@code vn.xnk.common}.
 * Transaction bao ngoài aspect kiểm toán: {@code @Audited} và {@code AuditPublisher} ghi outbox kiểu MANDATORY.
 */
@Configuration(proxyBeanMethods = false)
@EntityScan(basePackages = "vn.xnk.logistics")
@EnableJpaRepositories(basePackages = "vn.xnk.logistics")
@EnableConfigurationProperties({MinioProperties.class, ClamAvProperties.class})
@EnableTransactionManagement(order = Ordered.HIGHEST_PRECEDENCE)
public class LogisticsPersistenceConfig {

    /** Đồng hồ hệ thống; test thay bằng đồng hồ cố định. Ngày nghiệp vụ tính theo Asia/Ho_Chi_Minh. */
    @Bean
    public Clock logisticsClock() {
        return Clock.systemUTC();
    }
}
