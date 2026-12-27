package vn.xnk.master.identity;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.master.support.MasterIntegrationTest;

/** Quyền và vai trò do {@code db/seed} nạp phải khớp contracts/permissions.md (permission-matrix.yaml). */
class SeededPermissionsIT extends MasterIntegrationTest {

    @Test
    void everyMatrixPermissionIsSeeded() {
        assertThat(jdbc.queryForList("SELECT code FROM permission", String.class))
                .containsAll(PermissionMatrix.load().permissions().stream().map(p -> p.code()).toList());
    }

    @Test
    void everyRoleHasExactlyTheMatrixPermissions() {
        var roles = PermissionMatrix.load().roles();
        assertThat(roles).isNotEmpty();
        assertThat(roles).allSatisfy(role -> assertThat(jdbc.queryForList("""
                SELECT p.code FROM role r JOIN role_permission rp ON rp.role_id = r.id
                JOIN permission p ON p.id = rp.permission_id WHERE r.code = ?
                """, String.class, role.code())).as(role.code())
                .containsExactlyInAnyOrderElementsOf(role.permissions()));
    }
}
