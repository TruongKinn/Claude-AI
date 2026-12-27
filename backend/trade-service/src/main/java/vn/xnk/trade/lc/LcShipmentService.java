package vn.xnk.trade.lc;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Điền ngày giao hàng của L/C khi lô hàng đầu tiên của đơn khởi hành (thiết kế F6). Không bao giờ ghi đè ngày đã có.
 */
@Service
public class LcShipmentService {

    private static final Logger log = LoggerFactory.getLogger(LcShipmentService.class);
    /** Chưa chốt nghĩa vụ thanh toán: ngày giao hàng còn ý nghĩa. */
    private static final Set<LcStatus> FILLABLE =
            Set.of(LcStatus.DRAFT, LcStatus.ISSUED, LcStatus.PRESENTED, LcStatus.DISCREPANT);

    private final LetterOfCreditRepository letters;

    public LcShipmentService(LetterOfCreditRepository letters) {
        this.letters = letters;
    }

    @Transactional
    public void markShipped(UUID contractId, UUID orderId, LocalDate shippedDate) {
        for (LetterOfCredit lc : targets(letters.lockByContractId(contractId), orderId)) {
            if (lc.fillShippedDate(shippedDate)) {
                log.info("L/C {}: điền ngày giao hàng {} từ lô hàng của đơn {}", lc.getId(), shippedDate, orderId);
            }
        }
    }

    /**
     * L/C được điền: các L/C gắn đúng đơn. Đơn không có L/C riêng thì lấy L/C ISSUED không gắn đơn, chỉ khi hợp đồng có
     * đúng một L/C như vậy (nhiều hơn thì không đoán, người dùng nhập tay).
     */
    static List<LetterOfCredit> targets(List<LetterOfCredit> ofContract, UUID orderId) {
        List<LetterOfCredit> linked = ofContract.stream()
                .filter(l -> orderId.equals(l.getOrderId()) && l.getStatus() != LcStatus.CANCELLED)
                .toList();
        if (!linked.isEmpty()) {
            return linked.stream().filter(l -> FILLABLE.contains(l.getStatus())).toList();
        }
        List<LetterOfCredit> unlinked = ofContract.stream()
                .filter(l -> l.getOrderId() == null && l.getStatus() == LcStatus.ISSUED)
                .toList();
        return unlinked.size() == 1 ? unlinked : List.of();
    }
}
