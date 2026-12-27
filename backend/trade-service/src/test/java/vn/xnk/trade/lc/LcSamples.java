package vn.xnk.trade.lc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import vn.xnk.trade.common.Direction;
import vn.xnk.trade.contract.Contract;
import vn.xnk.trade.contract.Incoterm;

/** L/C mẫu cho test đơn vị (không cần Spring hay CSDL). */
final class LcSamples {

    static final LocalDate ISSUE = LocalDate.of(2026, 1, 1);
    static final LocalDate LATEST_SHIPMENT = LocalDate.of(2026, 3, 1);
    static final LocalDate EXPIRY = LocalDate.of(2026, 3, 20);

    private LcSamples() {
    }

    static LetterOfCredit lc(LcStatus status, UUID orderId, LocalDate shipped) {
        Contract contract = new Contract(UUID.randomUUID(), "HD-1", UUID.randomUUID(), UUID.randomUUID(),
                Direction.EXPORT, Incoterm.FOB, null, "USD", BigDecimal.TEN, ISSUE, null, null);
        LetterOfCredit lc = new LetterOfCredit(UUID.randomUUID(), contract, new LetterOfCredit.Terms("LC-1", orderId,
                "Ngân hàng A", null, BigDecimal.TEN, null, ISSUE, EXPIRY, LATEST_SHIPMENT, 21, shipped, null));
        lc.changeStatus(status);
        return lc;
    }
}
