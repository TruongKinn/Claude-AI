package vn.xnk.master.identity;

import org.springframework.context.annotation.Primary;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.AccessContextCache;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Resolver của chính master: đọc quyền từ cơ sở dữ liệu thay vì gọi HTTP vào chính mình. Thay thế bản của
 * xnk-common (được đánh dấu {@link Primary}) để {@code @RequiresPermission} và {@code @Audited} dùng cùng nguồn.
 */
@Primary
@Component
public class MasterAccessContextResolver extends AccessContextResolver {

    private final AccessContextService access;

    public MasterAccessContextResolver(AccessContextCache cache, AccessContextService access) {
        super(cache);
        this.access = access;
    }

    @Override
    public AccessContext current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken jwt)) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED, "Chưa đăng nhập");
        }
        return access.accessContextBySub(jwt.getToken().getSubject())
                .orElseThrow(() -> new ApiException(ErrorCode.ACCESS_DENIED,
                        "Tài khoản không tồn tại hoặc đã bị vô hiệu"));
    }
}
