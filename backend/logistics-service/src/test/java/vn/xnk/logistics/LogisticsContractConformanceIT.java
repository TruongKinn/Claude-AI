package vn.xnk.logistics;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.springframework.web.method.HandlerMethod;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.testsupport.ContractConformanceSupport;
import vn.xnk.common.testsupport.ContractConformanceSupport.Operation;
import vn.xnk.logistics.support.LogisticsIntegrationTest;

/**
 * Endpoint thực tế của {@code /documents} khớp {@code logistics-service.yaml}: operationId, đường dẫn, phương thức và
 * {@code x-required-permission}. Thiếu hoặc thừa endpoint đều làm test thất bại.
 */
class LogisticsContractConformanceIT extends LogisticsIntegrationTest {

    static final Path CONTRACT = Path.of("../../specs/001-xnk-trade-management/contracts/openapi/logistics-service.yaml");

    @Autowired
    @org.springframework.beans.factory.annotation.Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mapping;

    @Test
    void documentEndpointsConformToTheContract() throws Exception {
        assertConforms("/documents");
    }

    @Test
    void shipmentEndpointsConformToTheContract() throws Exception {
        assertConforms("/shipments");
    }

    @Test
    void warehouseAndStockEndpointsConformToTheContract() throws Exception {
        assertConforms("/warehouses", "/stock-movements", "/stock-balances");
    }

    @Test
    void storageRiskAndPartnerDocumentEndpointsConformToTheContract() throws Exception {
        assertConforms("/storage-risks", "/partner-documents");
    }

    /** So khớp hai chiều giữa các đường dẫn bắt đầu bằng một trong các tiền tố với logistics-service.yaml. */
    private void assertConforms(String... prefixes) throws Exception {
        Set<Operation> contract = ContractConformanceSupport.readOperations(CONTRACT).stream()
                .filter(op -> startsWithAny(op.path(), prefixes))
                .collect(Collectors.toCollection(LinkedHashSet::new));

        Set<Operation> application = new LinkedHashSet<>();
        for (var entry : mapping.getHandlerMethods().entrySet()) {
            RequestMappingInfo info = entry.getKey();
            HandlerMethod handler = entry.getValue();
            RequiresPermission permission = handler.getMethodAnnotation(RequiresPermission.class);
            for (String pattern : info.getPatternValues()) {
                if (!pattern.startsWith(API) || !startsWithAny(pattern.substring(API.length()), prefixes)) {
                    continue;
                }
                String path = pattern.substring(API.length());
                for (var method : info.getMethodsCondition().getMethods()) {
                    application.add(new Operation(method.name(), path, handler.getMethod().getName(),
                            permission == null ? null : permission.value()));
                }
            }
        }

        assertThat(contract).isNotEmpty();
        ContractConformanceSupport.assertConforms(contract, application);
    }

    private static boolean startsWithAny(String path, String... prefixes) {
        for (String prefix : prefixes) {
            if (path.startsWith(prefix)) {
                return true;
            }
        }
        return false;
    }
}
