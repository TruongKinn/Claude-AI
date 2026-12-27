package vn.xnk.common.authz;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import org.junit.jupiter.api.Test;

/** Ma trận quyền (contracts/permissions.md mục 2, 3, 5): cấu trúc và các ràng buộc cố định. */
class PermissionMatrixTest {

    private final PermissionMatrix matrix = PermissionMatrix.load();

    @Test
    void hasNineRolesAndAllAreKnown() {
        assertThat(matrix.roles()).extracting(PermissionMatrix.Role::code).containsExactlyInAnyOrder(
                "GIAM_DOC_XNK", "NV_KINH_DOANH", "NV_CHUNG_TU", "LOGISTICS", "THU_KHO", "KE_TOAN",
                "HAI_QUAN_XEM", "QUAN_TRI", "DOI_TAC");
    }

    @Test
    void everyRolePermissionExistsInCatalog() {
        for (PermissionMatrix.Role role : matrix.roles()) {
            assertThat(matrix.permissionCodes()).as("quyền của %s", role.code())
                    .containsAll(role.permissions());
        }
    }

    @Test
    void partnerRoleIsOnlyInPartnerRealmAndHasOnlyItsOwnWritePermissions() {
        PermissionMatrix.Role partner = matrix.role("DOI_TAC");
        assertThat(partner.realm()).isEqualTo("PARTNER");
        assertThat(partner.permissions()).containsExactlyInAnyOrder(
                "order:read", "document:read", "document:download", "order:confirm", "document:partner_submit");
        assertThat(matrix.roles()).filteredOn(r -> !r.code().equals("DOI_TAC"))
                .allSatisfy(r -> assertThat(r.realm()).isEqualTo("INTERNAL"));
    }

    @Test
    void onlyDirectorAndLogisticsCanApproveDocumentsAndDirectorCanApproveOrders() {
        assertThat(matrix.rolesGranting("document:approve")).containsExactlyInAnyOrder("GIAM_DOC_XNK", "LOGISTICS");
        assertThat(matrix.rolesGranting("order:approve")).containsExactly("GIAM_DOC_XNK");
        assertThat(matrix.rolesGranting("contract:approve")).containsExactly("GIAM_DOC_XNK");
    }

    @Test
    void salesCannotApproveAnything() {
        Set<String> sales = matrix.permissionsOf("NV_KINH_DOANH");
        assertThat(sales).noneMatch(p -> p.endsWith(":approve"));
    }

    @Test
    void notificationReadIsImplicitForEveryone() {
        assertThat(matrix.implicitPermissions()).containsExactly("notification:read");
    }

    @Test
    void quanTriIsMarkedAsProposedRole() {
        assertThat(matrix.role("QUAN_TRI").proposed()).isTrue();
        assertThat(matrix.role("GIAM_DOC_XNK").proposed()).isFalse();
    }
}
