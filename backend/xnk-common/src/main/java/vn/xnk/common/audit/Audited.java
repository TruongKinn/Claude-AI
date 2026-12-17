package vn.xnk.common.audit;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Ghi nhật ký kiểm toán sau khi phương thức thành công. Thực thể là tham số UUID đầu tiên.
 * Cần transaction nghiệp vụ đang mở (xem {@link AuditPublisher}).
 */
@Documented
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface Audited {

    String action();

    String entityType();

    AuditPublisher.Kind kind() default AuditPublisher.Kind.CHANGE;
}
