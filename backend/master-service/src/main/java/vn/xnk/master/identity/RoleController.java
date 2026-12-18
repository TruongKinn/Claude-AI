package vn.xnk.master.identity;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.master.identity.IdentityDtos.PermissionView;
import vn.xnk.master.identity.IdentityDtos.RoleView;

/** Danh mục role và quyền để giao diện quản trị hiển thị (master-service.yaml, /roles và /permissions). */
@RestController
@RequestMapping("/api/master/v1")
public class RoleController {

    private final RoleService roles;

    public RoleController(RoleService roles) {
        this.roles = roles;
    }

    @GetMapping("/roles")
    @RequiresPermission("user:read")
    public List<RoleView> listRoles() {
        return roles.listRoles();
    }

    @GetMapping("/permissions")
    @RequiresPermission("user:read")
    public List<PermissionView> listPermissions() {
        return roles.listPermissions();
    }
}
