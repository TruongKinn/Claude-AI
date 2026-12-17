package vn.xnk.common.security;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Kiểm tra {@link RequiresPermission} trước khi chạy phương thức; thiếu quyền trả 403 (R7, FR-002). */
@Aspect
@Component
public class PermissionAspect {

    private final AccessContextResolver resolver;

    public PermissionAspect(AccessContextResolver resolver) {
        this.resolver = resolver;
    }

    @Around("@annotation(requiresPermission)")
    public Object check(ProceedingJoinPoint joinPoint, RequiresPermission requiresPermission) throws Throwable {
        AccessContext ctx = resolver.current();
        if (!ctx.hasPermission(requiresPermission.value())) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Thiếu quyền " + requiresPermission.value());
        }
        return joinPoint.proceed();
    }
}
