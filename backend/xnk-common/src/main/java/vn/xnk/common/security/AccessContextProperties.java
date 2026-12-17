package vn.xnk.common.security;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * TTL của bộ nhớ đệm AccessContext (R7): bản tươi 3 phút; bản cũ dùng khi master không trả lời,
 * tối đa 10 phút tính từ lần lấy thành công gần nhất, sau đó từ chối.
 */
@ConfigurationProperties("xnk.access-context")
public record AccessContextProperties(
        @DefaultValue("PT3M") Duration ttl,
        @DefaultValue("PT10M") Duration staleTtl) {
}
