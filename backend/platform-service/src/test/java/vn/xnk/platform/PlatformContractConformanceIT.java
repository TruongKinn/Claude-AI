package vn.xnk.platform;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.testsupport.ContractConformanceSupport;
import vn.xnk.common.testsupport.ContractConformanceSupport.Operation;
import vn.xnk.platform.support.AbstractPlatformIT;

/**
 * Endpoint của platform-service khớp {@code contracts/openapi/platform-service.yaml}: đúng phương thức, đường dẫn,
 * operationId ({@code @Operation}) và {@code x-required-permission} ({@code @RequiresPermission}). Thiếu hoặc thừa
 * đều lỗi. WebSocket ({@code /api/platform/v1/ws}) không có trong OpenAPI nên được loại (events.md mục 7).
 */
class PlatformContractConformanceIT extends AbstractPlatformIT {

    private static final Path CONTRACT = Path.of("..", "..", "specs", "001-xnk-trade-management", "contracts",
            "openapi", "platform-service.yaml");
    private static final String PREFIX = "/api/platform/v1";

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mapping;

    @Test
    void applicationEndpointsMatchTheContract() throws Exception {
        Set<Operation> contract = ContractConformanceSupport.readOperations(CONTRACT);
        Set<Operation> application = applicationOperations();

        ContractConformanceSupport.assertConforms(contract, application);
    }

    /** Kiểm riêng nhóm document-checks để lệch hợp đồng ở nhóm khác không che kết quả của nhóm này. */
    @Test
    void documentCheckEndpointsMatchTheContract() throws Exception {
        Set<Operation> contract = documentChecks(ContractConformanceSupport.readOperations(CONTRACT));

        assertThat(contract).hasSize(3);
        ContractConformanceSupport.assertConforms(contract, documentChecks(applicationOperations()));
    }

    private static Set<Operation> documentChecks(Set<Operation> operations) {
        return operations.stream().filter(o -> o.path().startsWith("/document-checks")).collect(Collectors.toSet());
    }

    private Set<Operation> applicationOperations() {
        Set<Operation> operations = new LinkedHashSet<>();
        for (var entry : mapping.getHandlerMethods().entrySet()) {
            RequestMappingInfo info = entry.getKey();
            HandlerMethod method = entry.getValue();
            // getDirectPaths() chỉ trả đường dẫn cố định; cần getPatternValues() để có cả đường dẫn có {id}.
            Set<String> paths = info.getPatternValues();
            for (String fullPath : paths) {
                if (!fullPath.startsWith(PREFIX + "/") || fullPath.equals(PREFIX + "/ws")) {
                    continue;
                }
                String path = fullPath.substring(PREFIX.length());
                String operationId = annotatedOperationId(method);
                RequiresPermission permission = method.getMethodAnnotation(RequiresPermission.class);
                for (var httpMethod : info.getMethodsCondition().getMethods()) {
                    operations.add(new Operation(httpMethod.name(), path, operationId,
                            permission == null ? null : permission.value()));
                }
            }
        }
        return operations;
    }

    private static String annotatedOperationId(HandlerMethod method) {
        io.swagger.v3.oas.annotations.Operation operation =
                method.getMethodAnnotation(io.swagger.v3.oas.annotations.Operation.class);
        return operation == null ? null : operation.operationId();
    }
}
