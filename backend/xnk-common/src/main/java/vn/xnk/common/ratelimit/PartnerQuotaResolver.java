package vn.xnk.common.ratelimit;

import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextCache;
import vn.xnk.common.security.Realm;
import vn.xnk.common.web.ApiException;

/**
 * Xác định khóa hạn mức đối tác (FR-034). Mọi tài khoản cổng của cùng một đối tác dùng chung một khóa, nên hạn mức
 * ngày là của đối tác chứ không của từng người dùng. Người dùng nội bộ, và yêu cầu chưa xác thực, không có khóa này.
 */
public class PartnerQuotaResolver {

    static final String KEY_PREFIX = "p:";

    private final AccessContextCache cache;

    public PartnerQuotaResolver(AccessContextCache cache) {
        this.cache = cache;
    }

    /** Khóa {@code p:<partnerId>} của người gọi nếu là tài khoản cổng; rỗng với mọi trường hợp khác. */
    public Optional<String> partnerKey() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken jwt)) {
            return Optional.empty();
        }
        AccessContext ctx;
        try {
            ctx = cache.get(jwt.getToken().getSubject());
        } catch (ApiException ex) {
            // Không lấy được phân quyền: bỏ qua hạn mức đối tác; yêu cầu nghiệp vụ sẽ tự báo lỗi phân quyền.
            return Optional.empty();
        }
        if (ctx == null || ctx.realm() != Realm.PARTNER || ctx.partnerIds().isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(KEY_PREFIX + ctx.partnerIds().iterator().next());
    }
}
