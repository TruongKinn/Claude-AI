package vn.xnk.master.identity;

import java.util.Set;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.config.MasterProperties;

/** Chỉ cho phép token có {@code azp} thuộc danh sách service nội bộ; token của người dùng bị 403. */
@Component
public class InternalCallerGuard {

    private final Set<String> allowedClients;

    public InternalCallerGuard(MasterProperties properties) {
        this.allowedClients = Set.copyOf(properties.internalClients());
    }

    public void requireServiceCaller() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken jwt)) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED, "Chưa đăng nhập");
        }
        String azp = jwt.getToken().getClaimAsString("azp");
        if (azp == null || !allowedClients.contains(azp)) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Chỉ token dịch vụ nội bộ được gọi endpoint này");
        }
    }
}
