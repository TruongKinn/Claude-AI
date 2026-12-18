package vn.xnk.finance;

import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.testsupport.ContractConformanceSupport;
import vn.xnk.common.testsupport.ContractConformanceSupport.Operation;
import vn.xnk.finance.support.FinanceIntegrationTest;

/**
 * Endpoint của finance-service khớp đúng {@code finance-service.yaml}: operationId, đường dẫn, phương thức và
 * {@code x-required-permission}. Thiếu hoặc thừa endpoint đều làm test thất bại.
 */
class FinanceContractConformanceIT extends FinanceIntegrationTest {

    static final Path CONTRACT = Path.of("../../specs/001-xnk-trade-management/contracts/openapi/finance-service.yaml");

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mapping;

    @Test
    void everyFinanceEndpointConformsToTheContract() throws Exception {
        Set<Operation> contract = new LinkedHashSet<>(ContractConformanceSupport.readOperations(CONTRACT));

        Set<Operation> application = new LinkedHashSet<>();
        for (var entry : mapping.getHandlerMethods().entrySet()) {
            HandlerMethod handler = entry.getValue();
            if (!handler.getBeanType().getName().startsWith("vn.xnk.finance")) {
                continue;
            }
            RequestMappingInfo info = entry.getKey();
            RequiresPermission permission = handler.getMethodAnnotation(RequiresPermission.class);
            for (String pattern : info.getPatternValues()) {
                if (!pattern.startsWith(API)) {
                    continue;
                }
                String path = pattern.substring(API.length());
                for (var method : info.getMethodsCondition().getMethods()) {
                    application.add(new Operation(method.name(), path, handler.getMethod().getName(),
                            permission == null ? null : permission.value()));
                }
            }
        }

        ContractConformanceSupport.assertConforms(contract, application);
    }
}
