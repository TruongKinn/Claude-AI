package vn.xnk.master.identity;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Đánh dấu điểm {@code /internal}: chỉ token dịch vụ (client credentials) của service trong danh sách
 * {@code xnk.master.internal-clients} được gọi. Kiểm tra thực hiện trong {@link InternalCallerGuard}.
 * Trong hợp đồng OpenAPI, điểm này có {@code x-required-permission: service-account}.
 */
@Documented
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface ServiceAccountOnly {
}
