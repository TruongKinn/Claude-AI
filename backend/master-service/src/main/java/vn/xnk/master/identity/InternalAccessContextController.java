package vn.xnk.master.identity;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.Realm;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.identity.IdentityDtos.AccessContextView;

/**
 * {@code GET /internal/users/{sub}/access-context} (R7). Không mở ra ngoài Nginx; chỉ token dịch vụ nội bộ.
 * Đường dẫn không có tiền tố {@code /api/master/v1} vì hợp đồng khai báo {@code servers: /}.
 */
@RestController
@RequestMapping("/internal/users")
public class InternalAccessContextController {

    private final UserService users;
    private final InternalCallerGuard guard;

    public InternalAccessContextController(UserService users, InternalCallerGuard guard) {
        this.users = users;
        this.guard = guard;
    }

    @GetMapping("/{sub}/access-context")
    @ServiceAccountOnly
    public AccessContextView getAccessContext(@PathVariable String sub,
            @RequestParam(required = false) Realm realm) {
        guard.requireServiceCaller();
        return users.internalAccessContext(sub, realm)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND,
                        "Không có tài khoản hoạt động cho sub này"));
    }
}
