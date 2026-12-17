package vn.xnk.common.observability;

import java.util.Map;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

/**
 * Mặc định chung của mọi service (R24, R25, R26, R27, R29): probe liveness và readiness tách riêng,
 * thông báo UTF-8 với tiếng Việt mặc định, Flyway đọc {@code db/common}, Kafka producer idempotent.
 * Thấp hơn mọi cấu hình của service nên service có thể ghi đè.
 */
public class XnkDefaultsEnvironmentPostProcessor implements EnvironmentPostProcessor {

    static final String SOURCE_NAME = "xnkCommonDefaults";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        Map<String, Object> defaults = Map.ofEntries(
                Map.entry("management.endpoint.health.probes.enabled", "true"),
                Map.entry("management.endpoint.health.group.liveness.include", "livenessState"),
                Map.entry("management.endpoint.health.group.readiness.include", "readinessState,db,redis"),
                Map.entry("management.endpoint.health.show-details", "when-authorized"),
                Map.entry("spring.messages.basename", "messages"),
                Map.entry("spring.messages.encoding", "UTF-8"),
                Map.entry("spring.messages.fallback-to-system-locale", "false"),
                Map.entry("spring.web.locale", "vi"),
                Map.entry("spring.flyway.locations", "classpath:db/common"),
                Map.entry("spring.kafka.producer.acks", "all"),
                Map.entry("spring.kafka.producer.properties.enable.idempotence", "true"));
        environment.getPropertySources().addLast(new MapPropertySource(SOURCE_NAME, defaults));
    }
}
