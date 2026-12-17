package vn.xnk.common.testsupport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Path;
import java.util.Set;
import org.junit.jupiter.api.Test;
import vn.xnk.common.testsupport.ContractConformanceSupport.Operation;

class ContractConformanceSupportTest {

    private static final Path SAMPLE = Path.of("src/test/resources/conformance/sample-service.yaml");

    @Test
    void readsOperationIdPathMethodAndPermission() throws Exception {
        Set<Operation> ops = ContractConformanceSupport.readOperations(SAMPLE);

        assertThat(ops).containsExactlyInAnyOrder(
                new Operation("GET", "/api/sample/v1/contracts", "listContracts", "contract:read"),
                new Operation("POST", "/api/sample/v1/contracts", "createContract", "contract:create"),
                new Operation("POST", "/api/sample/v1/contracts/{id}/approve", "approveContract", "contract:approve"));
    }

    @Test
    void matchingApplicationPasses() throws Exception {
        Set<Operation> contract = ContractConformanceSupport.readOperations(SAMPLE);
        ContractConformanceSupport.assertConforms(contract, contract);
    }

    @Test
    void missingEndpointFails() throws Exception {
        Set<Operation> contract = ContractConformanceSupport.readOperations(SAMPLE);
        Set<Operation> application = Set.of(new Operation("GET", "/api/sample/v1/contracts", "listContracts",
                "contract:read"));
        assertThatThrownBy(() -> ContractConformanceSupport.assertConforms(contract, application))
                .isInstanceOf(AssertionError.class);
    }
}
