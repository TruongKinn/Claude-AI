package vn.xnk.trade;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.testsupport.ContractConformanceSupport;
import vn.xnk.common.testsupport.ContractConformanceSupport.Operation;
import vn.xnk.trade.support.TradeIntegrationTest;

/**
 * Ứng dụng khớp {@code trade-service.yaml} cho nhóm contracts và orders: operationId, đường dẫn, phương thức và
 * {@code x-required-permission}. order-imports thuộc US7 nên chưa so khớp ở đây.
 */
class TradeContractConformanceIT extends TradeIntegrationTest {

    static final Path SPEC = Path.of("../../specs/001-xnk-trade-management/contracts/openapi/trade-service.yaml");

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mapping;

    @Test
    void contractAndOrderEndpointsMatchTheOpenApiContract() throws Exception {
        Set<Operation> contract = new LinkedHashSet<>();
        for (Operation op : ContractConformanceSupport.readOperations(SPEC)) {
            if (op.path().startsWith("/contracts") || op.path().startsWith("/orders")) {
                contract.add(op);
            }
        }
        assertThat(contract).hasSize(16);
        ContractConformanceSupport.assertConforms(contract, applicationOperations());
    }

    private Set<Operation> applicationOperations() {
        Set<Operation> app = new LinkedHashSet<>();
        mapping.getHandlerMethods().forEach((info, method) -> {
            RequiresPermission permission = method.getMethodAnnotation(RequiresPermission.class);
            io.swagger.v3.oas.annotations.Operation swagger =
                    method.getMethodAnnotation(io.swagger.v3.oas.annotations.Operation.class);
            if (permission == null || swagger == null) {
                return;
            }
            for (String pattern : info.getPathPatternsCondition().getPatternValues()) {
                String path = pattern.replace(API, "");
                if (!path.startsWith("/contracts") && !path.startsWith("/orders")) {
                    continue;
                }
                for (var m : info.getMethodsCondition().getMethods()) {
                    app.add(new Operation(m.name(), path, swagger.operationId(), permission.value()));
                }
            }
        });
        return app;
    }
}
