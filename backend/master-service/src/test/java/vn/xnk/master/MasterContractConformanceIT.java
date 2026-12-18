package vn.xnk.master;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.lang.reflect.Method;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.testsupport.ContractConformanceSupport;
import vn.xnk.common.testsupport.ContractConformanceSupport.Operation;
import vn.xnk.master.identity.ServiceAccountOnly;
import vn.xnk.master.support.DeferredContractOperations;
import vn.xnk.master.support.MasterIntegrationTest;

/**
 * Ứng dụng khớp hợp đồng {@code master-service.yaml}: cùng tập (phương thức, đường dẫn, operationId,
 * {@code x-required-permission}). Tên phương thức Java là operationId; đường dẫn bỏ tiền tố {@code /api/master/v1}
 * vì hợp đồng khai báo nó ở {@code servers}. Các thao tác hoãn ({@link DeferredContractOperations}) bị loại khỏi
 * vế hợp đồng; nếu chúng xuất hiện trong ứng dụng, test báo thừa để danh sách được cập nhật.
 */
class MasterContractConformanceIT extends MasterIntegrationTest {

    private static final Path CONTRACT = Path.of(
            "../../specs/001-xnk-trade-management/contracts/openapi/master-service.yaml");
    private static final String API_PREFIX = "/api/master/v1";
    private static final String SERVICE_ACCOUNT = "service-account";

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    @Test
    void applicationEndpointsMatchTheContract() throws IOException {
        Set<Operation> contract = ContractConformanceSupport.readOperations(CONTRACT);
        Set<Operation> expected = new LinkedHashSet<>();
        for (Operation op : contract) {
            if (!DeferredContractOperations.OPERATION_IDS.contains(op.operationId())) {
                expected.add(op);
            }
        }
        ContractConformanceSupport.assertConforms(expected, applicationOperations());
    }

    @Test
    void deferredOperationsAreDeclaredInTheContract() throws IOException {
        Set<String> contractIds = new LinkedHashSet<>();
        for (Operation op : ContractConformanceSupport.readOperations(CONTRACT)) {
            contractIds.add(op.operationId());
        }
        assertThat(contractIds).containsAll(DeferredContractOperations.OPERATION_IDS);
    }

    private Set<Operation> applicationOperations() {
        Set<Operation> operations = new LinkedHashSet<>();
        for (var entry : handlerMapping.getHandlerMethods().entrySet()) {
            RequestMappingInfo info = entry.getKey();
            HandlerMethod handler = entry.getValue();
            if (!handler.getBeanType().getName().startsWith("vn.xnk.master")) {
                continue;
            }
            Method method = handler.getMethod();
            String permission = permissionOf(method);
            for (String pattern : info.getPathPatternsCondition().getPatternValues()) {
                for (RequestMethod httpMethod : info.getMethodsCondition().getMethods()) {
                    operations.add(new Operation(httpMethod.name(), stripPrefix(pattern), method.getName(),
                            permission));
                }
            }
        }
        return operations;
    }

    private static String permissionOf(Method method) {
        RequiresPermission required = method.getAnnotation(RequiresPermission.class);
        if (required != null) {
            return required.value();
        }
        if (method.isAnnotationPresent(ServiceAccountOnly.class)) {
            return SERVICE_ACCOUNT;
        }
        return null;
    }

    private static String stripPrefix(String pattern) {
        return pattern.startsWith(API_PREFIX) ? pattern.substring(API_PREFIX.length()) : pattern;
    }
}
