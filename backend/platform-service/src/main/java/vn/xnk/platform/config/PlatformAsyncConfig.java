package vn.xnk.platform.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/** Luồng nền của job báo cáo và reindex. Hàng đợi có giới hạn để tránh tích tải không kiểm soát. */
@Configuration(proxyBeanMethods = false)
public class PlatformAsyncConfig {

    @Bean(name = "platformTaskExecutor")
    public ThreadPoolTaskExecutor platformTaskExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(4);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("platform-");
        executor.initialize();
        return executor;
    }
}
