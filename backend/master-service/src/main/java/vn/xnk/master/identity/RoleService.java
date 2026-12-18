package vn.xnk.master.identity;

import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.master.identity.IdentityDtos.PermissionView;
import vn.xnk.master.identity.IdentityDtos.RoleView;

/** Đọc danh mục role và quyền (dữ liệu tham chiếu, không ghi qua API). */
@Service
public class RoleService {

    private final RoleRepository roles;
    private final PermissionRepository permissions;

    public RoleService(RoleRepository roles, PermissionRepository permissions) {
        this.roles = roles;
        this.permissions = permissions;
    }

    @Transactional(readOnly = true)
    public List<RoleView> listRoles() {
        return roles.findAllByOrderByCodeAsc().stream()
                .map(r -> new RoleView(r.getCode(), r.getName(), r.getRealm(), r.getDescription(),
                        r.getPermissions().stream().map(Permission::getCode).sorted().toList()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PermissionView> listPermissions() {
        return permissions.findAllByOrderByCodeAsc().stream()
                .map(p -> new PermissionView(p.getCode(), p.getDescription(), p.isImplicit()))
                .toList();
    }
}
