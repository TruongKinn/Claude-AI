package vn.xnk.platform;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import vn.xnk.common.authz.AuthorizationMatrixSupport;
import vn.xnk.common.authz.AuthorizationMatrixSupport.Expected;
import vn.xnk.common.authz.AuthorizationMatrixSupport.MatrixCase;
import vn.xnk.common.authz.PermissionMatrix;
import vn.xnk.common.util.Ids;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * Ma trận phân quyền của platform-service (contracts/permissions.md mục 6). Sinh ca từ
 * {@code contracts/openapi/platform-service.yaml} bằng bộ sinh của xnk-common. Mỗi thao tác:
 * <ul>
 *   <li>không token: 401;</li>
 *   <li>thiếu permission: đúng 403;</li>
 *   <li>có permission và phạm vi: không phải 401 hay 403 (kết quả nghiệp vụ do test của từng tính năng kiểm);</li>
 *   <li>ngoài phạm vi theo id: 404.</li>
 * </ul>
 */
class PlatformAuthorizationMatrixIT extends AbstractPlatformIT {

    private static final Path CONTRACT = Path.of("..", "..", "specs", "001-xnk-trade-management", "contracts",
            "openapi", "platform-service.yaml");
    private static final String PREFIX = "/api/platform/v1";

    @TestFactory
    List<DynamicTest> matrix() throws Exception {
        List<AuthorizationMatrixSupport.Operation> operations = AuthorizationMatrixSupport.readOperations(CONTRACT);
        assertThat(operations).isNotEmpty();
        List<DynamicTest> tests = new java.util.ArrayList<>();

        for (AuthorizationMatrixSupport.Operation op : operations) {
            tests.add(DynamicTest.dynamicTest("không token: " + op.operationId(), () -> {
                MvcResult result = call(request(op), null);
                assertThat(result.getResponse().getStatus()).isEqualTo(401);
            }));
        }

        for (MatrixCase matrixCase : AuthorizationMatrixSupport.generate(operations, PermissionMatrix.load())) {
            AuthorizationMatrixSupport.Operation op = matrixCase.operation();
            tests.add(DynamicTest.dynamicTest(op.operationId() + " — " + matrixCase.label(), () -> {
                assertMatrixCase(op, matrixCase.expected(), matrixCase.label());
            }));
        }

        // Thao tác không khai báo permission (x-required-permission: null): người đăng nhập không bị 401/403.
        for (AuthorizationMatrixSupport.Operation op : operations) {
            if (op.requiredPermission() != null) {
                continue;
            }
            tests.add(DynamicTest.dynamicTest(op.operationId() + " — mở cho người đăng nhập", () -> {
                String sub = "sub-matrix-open-" + Ids.newUuidV7();
                grant(sub, internalUser(Ids.newUuidV7(), sub, Set.of(), Set.of(Ids.newUuidV7())));
                MvcResult result = call(request(op), bearer(sub));
                assertThat(result.getResponse().getStatus()).isNotIn(401, 403);
            }));
        }
        return tests;
    }

    private void assertMatrixCase(AuthorizationMatrixSupport.Operation op, Expected expected, String label)
            throws Exception {
        String sub = "sub-matrix-" + Ids.newUuidV7();
        UUID branch = Ids.newUuidV7();
        Set<String> permissions = expected == Expected.FORBIDDEN || expected == Expected.SELF_APPROVAL_FORBIDDEN
                ? Set.of()
                : Set.of(op.requiredPermission());
        grant(sub, internalUser(Ids.newUuidV7(), sub, permissions, Set.of(branch)));

        int status = call(request(op), bearer(sub)).getResponse().getStatus();
        switch (expected) {
            case FORBIDDEN, SELF_APPROVAL_FORBIDDEN -> assertThat(status).as(label).isEqualTo(403);
            case NOT_FOUND -> assertThat(status).as(label).isEqualTo(404);
            case FILTERED, SUCCESS -> assertThat(status).as(label).isNotIn(401, 403);
            default -> throw new IllegalStateException("Kỳ vọng chưa xử lý: " + expected);
        }
    }

    private MockHttpServletRequestBuilder request(AuthorizationMatrixSupport.Operation op) {
        String path = PREFIX + op.path().replace("{id}", Ids.newUuidV7().toString());
        MockHttpServletRequestBuilder builder = switch (op.method()) {
            case "POST" -> MockMvcRequestBuilders.post(path);
            case "PUT" -> MockMvcRequestBuilders.put(path);
            case "PATCH" -> MockMvcRequestBuilders.patch(path);
            case "DELETE" -> MockMvcRequestBuilders.delete(path);
            default -> MockMvcRequestBuilders.get(path);
        };
        if (path.endsWith("/search")) {
            builder.param("q", "abc");
        }
        if (path.endsWith("/report-jobs") && "POST".equals(op.method())) {
            builder.contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"ORDERS\"}");
        }
        if (path.endsWith("/assistant/chat") && "POST".equals(op.method())) {
            builder.contentType(MediaType.APPLICATION_JSON)
                    .content("{\"messages\":[{\"role\":\"user\",\"content\":\"xin chào\"}]}");
        }
        if (path.endsWith("/notification-preferences") && "PUT".equals(op.method())) {
            builder.contentType(MediaType.APPLICATION_JSON).content("[]");
        }
        if (path.endsWith("/document-checks")) {
            if ("POST".equals(op.method())) {
                builder.contentType(MediaType.APPLICATION_JSON)
                        .content("{\"documentId\":\"" + Ids.newUuidV7() + "\"}");
            } else {
                builder.param("documentId", Ids.newUuidV7().toString());
            }
        }
        return builder;
    }
}
