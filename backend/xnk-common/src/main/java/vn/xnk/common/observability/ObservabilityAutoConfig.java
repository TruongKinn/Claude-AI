package vn.xnk.common.observability;

import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.micrometer.metrics.autoconfigure.MeterRegistryCustomizer;
import org.springframework.context.annotation.Bean;

/** Thẻ chung cho mọi metric (R24): tên service, để dashboard Grafana lọc theo service. */
@AutoConfiguration
public class ObservabilityAutoConfig {

    @Bean
    public MeterRegistryCustomizer<MeterRegistry> xnkCommonMetricTags(
            @Value("${spring.application.name:xnk-service}") String application) {
        return registry -> registry.config().commonTags("service", application);
    }
}
