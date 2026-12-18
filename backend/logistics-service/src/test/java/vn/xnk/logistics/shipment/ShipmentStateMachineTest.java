package vn.xnk.logistics.shipment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Máy trạng thái lô hàng (data-model.md mục 3): chỉ đi tiến theo thứ tự, hủy được trước IN_TRANSIT. Thuần logic. */
class ShipmentStateMachineTest {

    @ParameterizedTest(name = "{0} -> {1}")
    @CsvSource({
            "PLANNED, BOOKED",
            "BOOKED, IN_TRANSIT",
            "IN_TRANSIT, ARRIVED",
            "ARRIVED, CUSTOMS_CLEARANCE",
            "CUSTOMS_CLEARANCE, DELIVERED",
            "DELIVERED, CLOSED",
            "PLANNED, CANCELLED",
            "BOOKED, CANCELLED"
    })
    void allowsForwardStepsInOrderAndCancelBeforeInTransit(ShipmentStatus from, ShipmentStatus to) {
        assertThat(ShipmentStateMachine.next(from, to)).isEqualTo(to);
    }

    @ParameterizedTest(name = "{0} khong duoc sang {1} (nhay coc)")
    @CsvSource({
            "PLANNED, IN_TRANSIT",
            "PLANNED, ARRIVED",
            "PLANNED, CLOSED",
            "BOOKED, ARRIVED",
            "IN_TRANSIT, DELIVERED",
            "ARRIVED, DELIVERED",
            "CUSTOMS_CLEARANCE, CLOSED"
    })
    void rejectsSkippingStatuses(ShipmentStatus from, ShipmentStatus to) {
        assertRejected(from, to);
    }

    @ParameterizedTest(name = "{0} khong duoc lui ve {1}")
    @CsvSource({
            "BOOKED, PLANNED",
            "IN_TRANSIT, BOOKED",
            "ARRIVED, IN_TRANSIT",
            "DELIVERED, CUSTOMS_CLEARANCE",
            "CLOSED, DELIVERED"
    })
    void rejectsGoingBackwards(ShipmentStatus from, ShipmentStatus to) {
        assertRejected(from, to);
    }

    @ParameterizedTest(name = "{0} khong duoc hủy")
    @CsvSource({"IN_TRANSIT", "ARRIVED", "CUSTOMS_CLEARANCE", "DELIVERED"})
    void cancelIsRejectedFromInTransitOnwards(ShipmentStatus from) {
        assertRejected(from, ShipmentStatus.CANCELLED);
    }

    @ParameterizedTest(name = "{0} la trang thai cuoi")
    @CsvSource({"CLOSED", "CANCELLED"})
    void closedAndCancelledAreTerminal(ShipmentStatus from) {
        for (ShipmentStatus to : ShipmentStatus.values()) {
            assertRejected(from, to);
        }
    }

    @Test
    void sameStatusIsNotATransition() {
        assertRejected(ShipmentStatus.PLANNED, ShipmentStatus.PLANNED);
    }

    @Test
    void receivingIsAllowedOnlyFromArrivedOnwards() {
        assertThat(ShipmentStateMachine.isReceivable(ShipmentStatus.ARRIVED)).isTrue();
        assertThat(ShipmentStateMachine.isReceivable(ShipmentStatus.CUSTOMS_CLEARANCE)).isTrue();
        assertThat(ShipmentStateMachine.isReceivable(ShipmentStatus.DELIVERED)).isTrue();
        assertThat(ShipmentStateMachine.isReceivable(ShipmentStatus.CLOSED)).isTrue();
        assertThat(ShipmentStateMachine.isReceivable(ShipmentStatus.IN_TRANSIT)).isFalse();
        assertThat(ShipmentStateMachine.isReceivable(ShipmentStatus.CANCELLED)).isFalse();
    }

    private static void assertRejected(ShipmentStatus from, ShipmentStatus to) {
        assertThatThrownBy(() -> ShipmentStateMachine.next(from, to))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ErrorCode.INVALID_STATE_TRANSITION);
    }
}
