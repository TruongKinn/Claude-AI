package vn.xnk.master.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.core.Ordered;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Quét entity và repository của master-service. xnk-common chỉ quét {@code vn.xnk.common}.
 *
 * <p>Transaction bao ngoài aspect kiểm toán: {@code @Audited} phát sự kiện qua outbox kiểu MANDATORY,
 * nên phải chạy trong cùng transaction nghiệp vụ (R11, FR-030).
 */
@Configuration(proxyBeanMethods = false)
@EntityScan(basePackages = "vn.xnk.master")
@EnableJpaRepositories(basePackages = "vn.xnk.master")
@EnableConfigurationProperties(MasterProperties.class)
@EnableTransactionManagement(order = Ordered.HIGHEST_PRECEDENCE)
public class MasterPersistenceConfig {
}
