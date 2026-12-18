package vn.xnk.logistics.shipment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.logistics.shipment.ShipmentDtos.Container;

/** Số container duy nhất trong một lô hàng (logistics-service.yaml, PUT /shipments/{id}/containers). Thuần logic. */
class ContainerUniquenessTest {

    @Test
    void distinctContainerNumbersPass() {
        assertThatNoException(List.of(container("MSCU1234567"), container("TEMU7654321")));
    }

    @Test
    void duplicateNumberIsRejected() {
        assertThatThrownBy(() -> ContainerRules.requireUnique(List.of(container("MSCU1234567"),
                container("MSCU1234567"))))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    assertThat(((ApiException) ex).getCode()).isEqualTo(ErrorCode.VALIDATION_ERROR);
                    assertThat(((ApiException) ex).getFieldErrors())
                            .extracting(f -> f.field())
                            .containsExactly("containers[1].containerNo");
                });
    }

    @Test
    void duplicateDetectionIgnoresCaseAndSurroundingSpaces() {
        assertThatThrownBy(() -> ContainerRules.requireUnique(List.of(container("mscu1234567"),
                container(" MSCU1234567 "))))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void blankNumberIsRejected() {
        assertThatThrownBy(() -> ContainerRules.requireUnique(List.of(container("   "))))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void nullEntryIsRejectedAsValidationErrorNotAnException() {
        List<Container> withNull = new java.util.ArrayList<>();
        withNull.add(null);
        assertThatThrownBy(() -> ContainerRules.requireUnique(withNull))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo(ErrorCode.VALIDATION_ERROR));
    }

    @Test
    void emptyListIsAllowed() {
        assertThatNoException(List.of());
    }

    private static Container container(String no) {
        return new Container(no, "40HC", null);
    }

    private static void assertThatNoException(List<Container> containers) {
        ContainerRules.requireUnique(containers);
    }
}
