package vn.xnk.platform.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import vn.xnk.platform.assistant.AssistantProperties;

/**
 * Quét entity và repository của platform-service. xnk-common chỉ quét package {@code vn.xnk.common}
 * (xem tài liệu tích hợp trong XnkCommonAutoConfiguration), nên mỗi service khai báo package của mình.
 */
@Configuration(proxyBeanMethods = false)
@EntityScan(basePackages = "vn.xnk.platform")
@EnableJpaRepositories(basePackages = "vn.xnk.platform")
@EnableConfigurationProperties(AssistantProperties.class)
public class PlatformPersistenceConfig {
}
