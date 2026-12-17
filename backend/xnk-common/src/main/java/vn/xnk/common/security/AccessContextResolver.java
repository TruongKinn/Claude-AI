package vn.xnk.common.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Lấy AccessContext của người dùng đang đăng nhập từ claim {@code sub} (R7). */
@Component
public class AccessContextResolver {

    private final AccessContextCache cache;

    public AccessContextResolver(AccessContextCache cache) {
        this.cache = cache;
    }

    public AccessContext current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwt) {
            return cache.get(jwt.getToken().getSubject());
        }
        throw new ApiException(ErrorCode.UNAUTHENTICATED, "Chưa đăng nhập");
    }
}
