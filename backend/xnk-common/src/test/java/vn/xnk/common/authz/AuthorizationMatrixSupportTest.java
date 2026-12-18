package vn.xnk.common.authz;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Expected;
import vn.xnk.common.authz.AuthorizationMatrixSupport.MatrixCase;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Operation;

/** Sinh ca phân quyền từ OpenAPI (contracts/permissions.md mục 6). Dùng tệp mẫu có đủ các loại thao tác. */
class AuthorizationMatrixSupportTest {

    private static final Path SAMPLE = Path.of("src/test/resources/authz/sample-authz.yaml");

    @Test
    void readsPermissionScopeAndRule() throws Exception {
        List<Operation> ops = AuthorizationMatrixSupport.readOperations(SAMPLE);

        assertThat(ops).containsExactlyInAnyOrder(
                new Operation("listOrders", "GET", "/api/trade/v1/orders", "order:read", List.of("BRANCH", "PARTNER"), null),
                new Operation("getOrder", "GET", "/api/trade/v1/orders/{id}", "order:read", List.of("BRANCH", "PARTNER"), null),
                new Operation("approveDocument", "POST", "/api/logistics/v1/documents/{id}/approve",
                        "document:approve", List.of(), "SELF_APPROVAL_FORBIDDEN"),
                new Operation("listRoles", "GET", "/api/master/v1/roles", "user:read", List.of(), null),
                new Operation("me", "GET", "/api/master/v1/me", null, List.of(), null));
    }

    @Test
    void operationWithoutPermissionIsNotGenerated() throws Exception {
        List<MatrixCase> cases = AuthorizationMatrixSupport.generate(
                AuthorizationMatrixSupport.readOperations(SAMPLE), PermissionMatrix.load());

        assertThat(cases).noneMatch(c -> c.operation().operationId().equals("me"));
    }

    @Test
    void scopedReadGeneratesFourCasesWithExpectedOutcomes() throws Exception {
        List<MatrixCase> cases = AuthorizationMatrixSupport.generate(
                AuthorizationMatrixSupport.readOperations(SAMPLE), PermissionMatrix.load());

        // listOrders có phạm vi nhưng không có {id}: ngoài phạm vi là lọc kết quả, không phải 404.
        assertThat(casesFor(cases, "listOrders")).extracting(MatrixCase::expected)
                .containsExactlyInAnyOrder(Expected.SUCCESS, Expected.FORBIDDEN, Expected.FILTERED);
        // getOrder có {id}: ngoài phạm vi trả 404 (FR-004).
        assertThat(casesFor(cases, "getOrder")).extracting(MatrixCase::expected)
                .containsExactlyInAnyOrder(Expected.SUCCESS, Expected.FORBIDDEN, Expected.NOT_FOUND);
    }

    @Test
    void selfApprovalRuleAddsForbiddenCase() throws Exception {
        List<MatrixCase> cases = AuthorizationMatrixSupport.generate(
                AuthorizationMatrixSupport.readOperations(SAMPLE), PermissionMatrix.load());

        assertThat(casesFor(cases, "approveDocument")).extracting(MatrixCase::expected)
                .contains(Expected.SELF_APPROVAL_FORBIDDEN);
        assertThat(casesFor(cases, "approveDocument")).extracting(MatrixCase::expected)
                .doesNotContain(Expected.FILTERED);
    }

    @Test
    void forbiddenStatusIsThe403ForPermissionAndSelfApproval() {
        assertThat(Expected.FORBIDDEN.status()).isEqualTo(403);
        assertThat(Expected.SELF_APPROVAL_FORBIDDEN.status()).isEqualTo(403);
        assertThat(Expected.NOT_FOUND.status()).isEqualTo(404);
        assertThat(Expected.SUCCESS.matches(204)).isTrue();
        assertThat(Expected.FORBIDDEN.matches(404)).isFalse();
    }

    private static List<MatrixCase> casesFor(List<MatrixCase> cases, String operationId) {
        return cases.stream().filter(c -> c.operation().operationId().equals(operationId)).toList();
    }
}
