package vn.xnk.common.authz;

import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import tools.jackson.databind.JsonNode;
import tools.jackson.dataformat.yaml.YAMLMapper;

/**
 * Sinh ca kiểm thử phân quyền từ OpenAPI (contracts/permissions.md mục 6). Với mỗi thao tác có
 * {@code x-required-permission}:
 * <ol>
 *   <li>{@link Expected#SUCCESS}: người có quyền và trong phạm vi, kỳ vọng 2xx.</li>
 *   <li>{@link Expected#FORBIDDEN}: người thiếu quyền, kỳ vọng 403.</li>
 *   <li>Ngoài phạm vi, chỉ khi có {@code x-scope}: có {@code {id}} thì kỳ vọng 404; không có thì
 *       {@link Expected#FILTERED} (kết quả không chứa mục ngoài phạm vi).</li>
 *   <li>{@link Expected#SELF_APPROVAL_FORBIDDEN}: chỉ khi {@code x-rule} chứa SELF_APPROVAL, kỳ vọng 403.</li>
 * </ol>
 * Thao tác không có quyền (x-required-permission: null) không sinh ca.
 */
public final class AuthorizationMatrixSupport {

    private static final YAMLMapper YAML = YAMLMapper.builder().build();

    private AuthorizationMatrixSupport() {
    }

    public enum Expected {
        SUCCESS(200, 299),
        FORBIDDEN(403, 403),
        NOT_FOUND(404, 404),
        FILTERED(200, 299),
        SELF_APPROVAL_FORBIDDEN(403, 403);

        private final int min;
        private final int max;

        Expected(int min, int max) {
            this.min = min;
            this.max = max;
        }

        /** Mã HTTP tối thiểu được chấp nhận; FILTERED và SUCCESS đều là 2xx. */
        public int status() {
            return min;
        }

        public boolean matches(int httpStatus) {
            return httpStatus >= min && httpStatus <= max;
        }
    }

    public record Operation(String operationId, String method, String path, String requiredPermission,
            List<String> scopes, String rule) {

        public Operation {
            scopes = scopes == null ? List.of() : List.copyOf(scopes);
        }

        public boolean hasIdPathParameter() {
            return path.contains("{id}");
        }
    }

    public record MatrixCase(Operation operation, Expected expected, String label) {
    }

    public static List<Operation> readOperations(Path openApi) throws IOException {
        JsonNode root = YAML.readTree(openApi.toFile());
        List<Operation> operations = new ArrayList<>();
        JsonNode paths = root.get("paths");
        if (paths == null) {
            return operations;
        }
        for (var pathEntry : paths.properties()) {
            for (var methodEntry : pathEntry.getValue().properties()) {
                String method = methodEntry.getKey();
                if (!List.of("get", "post", "put", "patch", "delete").contains(method)) {
                    continue;
                }
                JsonNode op = methodEntry.getValue();
                operations.add(new Operation(
                        text(op, "operationId"),
                        method.toUpperCase(),
                        pathEntry.getKey(),
                        text(op, "x-required-permission"),
                        scopes(op.get("x-scope")),
                        text(op, "x-rule")));
            }
        }
        return operations;
    }

    public static List<MatrixCase> generate(List<Operation> operations, PermissionMatrix matrix) {
        List<MatrixCase> cases = new ArrayList<>();
        for (Operation op : operations) {
            if (op.requiredPermission() == null) {
                continue;
            }
            cases.add(new MatrixCase(op, Expected.SUCCESS, "được phép"));
            cases.add(new MatrixCase(op, Expected.FORBIDDEN, "thiếu quyền " + op.requiredPermission()));
            if (!op.scopes().isEmpty()) {
                cases.add(op.hasIdPathParameter()
                        ? new MatrixCase(op, Expected.NOT_FOUND, "ngoài phạm vi theo id")
                        : new MatrixCase(op, Expected.FILTERED, "ngoài phạm vi bị lọc"));
            }
            if (op.rule() != null && op.rule().contains("SELF_APPROVAL")) {
                cases.add(new MatrixCase(op, Expected.SELF_APPROVAL_FORBIDDEN, "tự duyệt"));
            }
        }
        return cases;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? null : value.asString();
    }

    private static List<String> scopes(JsonNode node) {
        List<String> result = new ArrayList<>();
        if (node == null || node.isNull()) {
            return result;
        }
        if (node.isArray()) {
            node.forEach(n -> result.add(n.asString()));
        } else {
            result.add(node.asString());
        }
        return result;
    }
}
