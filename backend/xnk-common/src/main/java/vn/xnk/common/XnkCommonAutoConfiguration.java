package vn.xnk.common;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.scheduling.annotation.EnableScheduling;
import vn.xnk.common.audit.AuditPublisher;
import vn.xnk.common.audit.AuditedAspect;
import vn.xnk.common.batch.BatchSupport;
import vn.xnk.common.batch.ShedLockConfig;
import vn.xnk.common.crypto.CryptoAdminController;
import vn.xnk.common.crypto.CryptoConfig;
import vn.xnk.common.crypto.CryptoProperties;
import vn.xnk.common.jobs.DynamicJobScheduler;
import vn.xnk.common.jobs.JobAdminService;
import vn.xnk.common.jobs.JobProperties;
import vn.xnk.common.jobs.JobRunService;
import vn.xnk.common.jobs.JobRunStore;
import vn.xnk.common.jobs.JobScheduleService;
import vn.xnk.common.jobs.JobScheduleStore;
import vn.xnk.common.jobs.JobSpecRegistry;
import vn.xnk.common.jobs.JobSupervisor;
import vn.xnk.common.idempotency.IdempotencyConfig;
import vn.xnk.common.idempotency.IdempotencyKeyRepository;
import vn.xnk.common.messaging.IdempotentEventHandler;
import vn.xnk.common.messaging.KafkaConsumerConfig;
import vn.xnk.common.observability.ObservabilityAutoConfig;
import vn.xnk.common.outbox.KafkaOutboxSender;
import vn.xnk.common.outbox.OutboxRelay;
import vn.xnk.common.outbox.OutboxScheduler;
import vn.xnk.common.outbox.OutboxWriter;
import vn.xnk.common.ratelimit.RateLimitConfig;
import vn.xnk.common.security.AccessContextCache;
import vn.xnk.common.security.AccessContextClient;
import vn.xnk.common.security.AccessContextInvalidationConsumer;
import vn.xnk.common.security.AccessContextProperties;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.MultiIssuerSecurityConfig;
import vn.xnk.common.security.PermissionAspect;
import vn.xnk.common.security.SecurityHeadersConfig;
import vn.xnk.common.security.ServiceTokenProvider;
import vn.xnk.common.security.XnkSecurityProperties;
import vn.xnk.common.web.ProblemDetailsAdvice;

/**
 * Cấu hình tự động của xnk-common. Mỗi service thêm vào {@code @EnableJpaRepositories} và
 * {@code @EntityScan} cho package của chính service (xem tài liệu tích hợp trong báo cáo).
 */
@AutoConfiguration(beforeName = {
        "org.springframework.boot.security.autoconfigure.web.servlet.ServletWebSecurityAutoConfiguration",
        "org.springframework.boot.security.autoconfigure.actuate.web.servlet.ManagementWebSecurityAutoConfiguration"})
@EnableScheduling
@EnableConfigurationProperties({XnkSecurityProperties.class, AccessContextProperties.class, JobProperties.class,
        CryptoProperties.class})
@EnableJpaRepositories(basePackages = "vn.xnk.common")
@EntityScan(basePackages = "vn.xnk.common")
@Import({
        ProblemDetailsAdvice.class,
        MultiIssuerSecurityConfig.class,
        SecurityHeadersConfig.class,
        ServiceTokenProvider.class,
        AccessContextClient.class,
        AccessContextCache.class,
        AccessContextResolver.class,
        AccessContextInvalidationConsumer.class,
        PermissionAspect.class,
        OutboxWriter.class,
        OutboxRelay.class,
        KafkaOutboxSender.class,
        OutboxScheduler.class,
        KafkaConsumerConfig.class,
        IdempotentEventHandler.class,
        IdempotencyKeyRepository.class,
        IdempotencyConfig.class,
        RateLimitConfig.class,
        AuditPublisher.class,
        AuditedAspect.class,
        ShedLockConfig.class,
        BatchSupport.class,
        JobRunStore.class,
        JobRunService.class,
        JobSpecRegistry.class,
        JobScheduleStore.class,
        DynamicJobScheduler.class,
        JobScheduleService.class,
        JobSupervisor.class,
        JobAdminService.class,
        CryptoConfig.class,
        CryptoAdminController.class,
        ObservabilityAutoConfig.class
})
public class XnkCommonAutoConfiguration {
}
