package vn.xnk.common.audit;

import java.util.UUID;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContextResolver;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/** Thực thi {@link Audited}: lấy thực thể từ tham số UUID đầu tiên và ghi qua {@link AuditPublisher}. */
@Aspect
@Component
public class AuditedAspect {

    private static final Logger log = LoggerFactory.getLogger(AuditedAspect.class);

    private final AuditPublisher publisher;
    private final AccessContextResolver resolver;

    public AuditedAspect(AuditPublisher publisher, AccessContextResolver resolver) {
        this.publisher = publisher;
        this.resolver = resolver;
    }

    @Around("@annotation(audited)")
    public Object audit(ProceedingJoinPoint joinPoint, Audited audited) throws Throwable {
        Object result = joinPoint.proceed();
        UUID entityId = firstUuid(joinPoint.getArgs());
        if (entityId == null) {
            log.warn("Bỏ qua nhật ký kiểm toán {}: không có tham số UUID", audited.action());
            return result;
        }
        publisher.publish(audited.kind(), audited.action(), audited.entityType(), entityId, null, null,
                actor(), null, null);
        return result;
    }

    private EventEnvelope.Actor actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken) {
            return EventEnvelope.Actor.user(resolver.current().userId(), null, null);
        }
        return EventEnvelope.Actor.system("anonymous");
    }

    private static UUID firstUuid(Object[] args) {
        for (Object arg : args) {
            if (arg instanceof UUID uuid) {
                return uuid;
            }
        }
        return null;
    }
}
