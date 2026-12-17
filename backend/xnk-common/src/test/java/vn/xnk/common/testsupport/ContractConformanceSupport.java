package vn.xnk.common.testsupport;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Set;
import tools.jackson.databind.JsonNode;
import tools.jackson.dataformat.yaml.YAMLMapper;

/**
 * So khớp endpoint thực tế của ứng dụng với {@code contracts/openapi/<service>.yaml}: operationId, đường dẫn,
 * phương thức và {@code x-required-permission} (contracts/permissions.md mục 6).
 */
public final class ContractConformanceSupport {

    private static final YAMLMapper YAML = YAMLMapper.builder().build();
    private static final Set<String> HTTP_METHODS = Set.of("get", "post", "put", "patch", "delete");

    private ContractConformanceSupport() {
    }

    public record Operation(String method, String path, String operationId, String requiredPermission) {
    }

    public static Set<Operation> readOperations(Path openApiYaml) throws IOException {
        JsonNode root = YAML.readTree(openApiYaml.toFile());
        Set<Operation> operations = new LinkedHashSet<>();
        JsonNode paths = root.get("paths");
        if (paths == null) {
            return operations;
        }
        for (var pathEntry : paths.properties()) {
            for (var methodEntry : pathEntry.getValue().properties()) {
                if (!HTTP_METHODS.contains(methodEntry.getKey())) {
                    continue;
                }
                JsonNode op = methodEntry.getValue();
                operations.add(new Operation(
                        methodEntry.getKey().toUpperCase(),
                        pathEntry.getKey(),
                        text(op, "operationId"),
                        text(op, "x-required-permission")));
            }
        }
        return operations;
    }

    /** Ứng dụng phải có đúng các endpoint trong hợp đồng: thiếu hoặc thừa đều lỗi. */
    public static void assertConforms(Set<Operation> contract, Set<Operation> application) {
        Set<Operation> missing = new LinkedHashSet<>(contract);
        missing.removeAll(application);
        Set<Operation> extra = new LinkedHashSet<>(application);
        extra.removeAll(contract);
        assertThat(missing).as("endpoint có trong hợp đồng nhưng ứng dụng thiếu").isEmpty();
        assertThat(extra).as("endpoint ứng dụng có nhưng hợp đồng không khai báo").isEmpty();
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? null : value.asString();
    }
}
