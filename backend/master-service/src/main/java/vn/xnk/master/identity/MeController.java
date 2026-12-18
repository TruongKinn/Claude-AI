package vn.xnk.master.identity;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.identity.IdentityDtos.CurrentUser;

/** Thông tin, quyền và phạm vi của người đăng nhập (master-service.yaml, /me). Không cần permission riêng. */
@RestController
@RequestMapping("/api/master/v1/me")
public class MeController {

    private final UserService users;

    public MeController(UserService users) {
        this.users = users;
    }

    @GetMapping
    public CurrentUser getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken jwt)) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED, "Chưa đăng nhập");
        }
        return users.currentUser(jwt.getToken().getSubject());
    }
}
