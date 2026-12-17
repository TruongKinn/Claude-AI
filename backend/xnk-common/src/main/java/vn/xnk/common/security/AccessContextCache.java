package vn.xnk.common.security;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Đệm AccessContext trong Redis (R7). Bản tươi có TTL ngắn; bản cũ còn giữ lâu hơn để dùng khi master
 * không trả lời. Quá thời gian bản cũ thì từ chối (fail closed), không cho qua.
 */
@Component
public class AccessContextCache {

    static final String FRESH_PREFIX = "xnk:ac:";
    static final String STALE_PREFIX = "xnk:ac-stale:";

    private static final Logger log = LoggerFactory.getLogger(AccessContextCache.class);

    private final StringRedisTemplate redis;
    private final ObjectMapper json;
    private final AccessContextClient client;
    private final AccessContextProperties props;

    public AccessContextCache(StringRedisTemplate redis, ObjectMapper json, AccessContextClient client,
            AccessContextProperties props) {
        this.redis = redis;
        this.json = json;
        this.client = client;
        this.props = props;
    }

    public AccessContext get(String keycloakSub) {
        String cached = redis.opsForValue().get(FRESH_PREFIX + keycloakSub);
        if (cached != null) {
            return json.readValue(cached, AccessContext.class);
        }
        AccessContext fresh;
        try {
            fresh = client.fetch(keycloakSub);
        } catch (ApiException ex) {
            throw ex;
        } catch (RuntimeException ex) {
            return fromStale(keycloakSub, ex);
        }
        if (fresh == null) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Tài khoản không tồn tại hoặc đã bị vô hiệu");
        }
        String value = json.writeValueAsString(fresh);
        redis.opsForValue().set(FRESH_PREFIX + keycloakSub, value, props.ttl());
        redis.opsForValue().set(STALE_PREFIX + keycloakSub, value, props.staleTtl());
        return fresh;
    }

    /** Xóa đệm khi nhận user.scope_changed (R7). */
    public void evict(String keycloakSub) {
        redis.delete(List.of(FRESH_PREFIX + keycloakSub, STALE_PREFIX + keycloakSub));
    }

    private AccessContext fromStale(String keycloakSub, RuntimeException cause) {
        String stale = redis.opsForValue().get(STALE_PREFIX + keycloakSub);
        if (stale == null) {
            log.warn("Master không trả lời và không còn bản đệm cho sub={}", keycloakSub, cause);
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Không lấy được phân quyền, vui lòng thử lại");
        }
        log.warn("Master không trả lời, dùng bản đệm cũ cho sub={}", keycloakSub, cause);
        return json.readValue(stale, AccessContext.class);
    }
}
